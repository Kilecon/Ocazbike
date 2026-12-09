import { and, desc, eq, isNull, lte, ne, or, sql } from "drizzle-orm";
import { shopDay } from "../../../kernel/shopCalendar";
import type { DataProtector } from "../../../shared/crypto/DataProtector";
import type { AppDatabase } from "../../../shared/database/db";
import {
  supportDailySequences,
  supportRequests,
} from "../../../shared/database/schema/support";
import { storedValue } from "../../../shared/database/storedValues";
import type {
  NotificationClaimResult,
  SupportRequestRepository,
} from "../application/ports";
import type {
  CreateSupportRequestInput,
  SupportRequestListItem,
  SupportRequestRecord,
} from "../domain/supportRequest";
import {
  formatSupportReference,
  SUPPORT_NOTIFICATION_STATUSES,
  SUPPORT_REQUEST_STATUSES,
  SUPPORT_REQUEST_TYPES,
} from "../domain/supportRequest";

const NOTIFICATION_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const STALE_ATTEMPT_MS = 5 * 60 * 1000;

export class DrizzleSupportRequestRepository
  implements SupportRequestRepository
{
  constructor(
    private readonly database: AppDatabase,
    private readonly protector: DataProtector,
  ) {}

  async create(
    input: CreateSupportRequestInput,
  ): Promise<SupportRequestRecord> {
    return this.database.transaction((transaction) => {
      const now = new Date();
      // References follow the shop's calendar day, like quotes and invoices.
      const date = shopDay(now.getTime());
      const [sequence] = transaction
        .insert(supportDailySequences)
        .values({ date, lastNumber: 1 })
        .onConflictDoUpdate({
          target: supportDailySequences.date,
          set: {
            lastNumber: sql`${supportDailySequences.lastNumber} + 1`,
          },
        })
        .returning({ lastNumber: supportDailySequences.lastNumber })
        .all();
      const reference = formatSupportReference(
        input.type,
        date,
        sequence.lastNumber,
      );
      const salt = this.protector.createSalt();
      const [request] = transaction
        .insert(supportRequests)
        .values({
          reference,
          type: input.type,
          title: this.protector.encrypt(input.title, salt),
          description: this.protector.encrypt(input.description, salt),
          encryptionSalt: salt.toString("base64url"),
          createdByUserId: input.createdByUserId,
          createdAt: now,
          discordNotificationStatus: "pending",
        })
        .returning()
        .all();
      if (request.createdByUserId !== input.createdByUserId) {
        throw new Error("Support request creator ID was not persisted");
      }

      return this.toRecord(request);
    });
  }

  async claimNotification(
    id: number,
    now: Date,
  ): Promise<NotificationClaimResult> {
    const nowMs = now.getTime();
    const [claimed] = this.database
      .update(supportRequests)
      .set({
        discordNotificationStatus: "sending",
        discordNotificationAttemptAt: now,
      })
      .where(
        and(
          eq(supportRequests.id, id),
          ne(supportRequests.status, "closed"),
          or(
            ne(supportRequests.discordNotificationStatus, "sending"),
            isNull(supportRequests.discordNotificationAttemptAt),
            lte(
              supportRequests.discordNotificationAttemptAt,
              new Date(nowMs - STALE_ATTEMPT_MS),
            ),
          ),
          or(
            ne(supportRequests.discordNotificationStatus, "sent"),
            isNull(supportRequests.discordNotifiedAt),
            lte(
              supportRequests.discordNotifiedAt,
              new Date(nowMs - NOTIFICATION_COOLDOWN_MS),
            ),
          ),
        ),
      )
      .returning()
      .all();

    if (claimed) return { claimed: true, request: this.toRecord(claimed) };

    const existing = this.database
      .select()
      .from(supportRequests)
      .where(eq(supportRequests.id, id))
      .get();
    if (!existing) return { claimed: false, reason: "not_found" };
    if (existing.status === "closed") {
      return { claimed: false, reason: "closed" };
    }

    if (
      existing.discordNotificationStatus === "sending" &&
      existing.discordNotificationAttemptAt &&
      existing.discordNotificationAttemptAt.getTime() > nowMs - STALE_ATTEMPT_MS
    ) {
      return {
        claimed: false,
        reason: "in_progress",
        retryAt: new Date(
          existing.discordNotificationAttemptAt.getTime() + STALE_ATTEMPT_MS,
        ).toISOString(),
      };
    }

    if (
      existing.discordNotificationStatus === "sent" &&
      existing.discordNotifiedAt &&
      existing.discordNotifiedAt.getTime() > nowMs - NOTIFICATION_COOLDOWN_MS
    ) {
      return {
        claimed: false,
        reason: "cooldown",
        retryAt: new Date(
          existing.discordNotifiedAt.getTime() + NOTIFICATION_COOLDOWN_MS,
        ).toISOString(),
      };
    }

    return { claimed: false, reason: "in_progress" };
  }

  async completeNotification(
    id: number,
    status: "sent" | "failed",
    notifiedAt: Date,
  ): Promise<SupportRequestRecord> {
    const [updated] = this.database
      .update(supportRequests)
      .set({
        discordNotificationStatus: status,
        ...(status === "sent"
          ? { discordNotifiedAt: notifiedAt, status: "pending" }
          : {}),
      })
      .where(eq(supportRequests.id, id))
      .returning()
      .all();
    if (!updated) throw new Error(`Support request ${id} was not found`);
    return this.toRecord(updated);
  }

  async setStatus(
    id: number,
    status: "pending" | "closed",
  ): Promise<SupportRequestRecord | null> {
    const updated = this.database
      .update(supportRequests)
      .set({ status })
      .where(eq(supportRequests.id, id))
      .returning()
      .get();
    return updated ? this.toRecord(updated) : null;
  }

  async listPage(input: {
    page: number;
    limit: number;
    type?: SupportRequestRecord["type"];
    status?: SupportRequestRecord["status"];
  }) {
    const filters = [
      ...(input.type ? [eq(supportRequests.type, input.type)] : []),
      ...(input.status ? [eq(supportRequests.status, input.status)] : []),
    ];
    const where = filters.length > 0 ? and(...filters) : undefined;
    const [{ total }] = this.database
      .select({ total: sql<number>`count(*)` })
      .from(supportRequests)
      .where(where)
      .all();
    const rows = this.database
      .select()
      .from(supportRequests)
      .where(where)
      .orderBy(desc(supportRequests.createdAt), desc(supportRequests.id))
      .limit(input.limit)
      .offset((input.page - 1) * input.limit)
      .all();

    return {
      requests: rows.map((row): SupportRequestListItem => {
        const { createdByUserId: _createdByUserId, ...request } =
          this.toRecord(row);
        return request;
      }),
      page: input.page,
      limit: input.limit,
      total,
    };
  }

  private toRecord(
    row: typeof supportRequests.$inferSelect,
  ): SupportRequestRecord {
    const title = this.protector.decrypt(row.title, row.encryptionSalt);
    const description = this.protector.decrypt(
      row.description,
      row.encryptionSalt,
    );
    if (title === null || description === null) {
      throw new Error(
        `Support request ${row.id} has incomplete encrypted data`,
      );
    }
    return {
      id: row.id,
      reference: row.reference,
      type: storedValue(
        SUPPORT_REQUEST_TYPES,
        row.type,
        "support request type",
      ),
      title,
      description,
      status: storedValue(
        SUPPORT_REQUEST_STATUSES,
        row.status,
        "support request status",
      ),
      createdByUserId: row.createdByUserId,
      createdAt: row.createdAt.toISOString(),
      discordNotificationStatus: storedValue(
        SUPPORT_NOTIFICATION_STATUSES,
        row.discordNotificationStatus,
        "support notification status",
      ),
      discordNotifiedAt: row.discordNotifiedAt?.toISOString() ?? null,
      discordNotificationAttemptAt:
        row.discordNotificationAttemptAt?.toISOString() ?? null,
    };
  }
}
