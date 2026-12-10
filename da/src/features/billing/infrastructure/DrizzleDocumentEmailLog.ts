import { and, eq, inArray, lt, max, sql } from "drizzle-orm";
import type { AppDatabase } from "../../../shared/database/db";
import { documentEmails } from "../../../shared/database/schema/operations";
import {
  type DocumentEmailLog,
  type DocumentEmailSentAt,
  EMAIL_RESERVATION_TIMEOUT_MS,
} from "../application/ports";
import type { DocumentKind } from "../domain/vocabulary";

function sameEmail(operationId: number, kind: DocumentKind, day: string) {
  return and(
    eq(documentEmails.operationId, operationId),
    eq(documentEmails.kind, kind),
    eq(documentEmails.sentOnDay, day),
  );
}

export class DrizzleDocumentEmailLog implements DocumentEmailLog {
  constructor(private readonly db: AppDatabase) {}

  async reserve(
    operationId: number,
    kind: DocumentKind,
    day: string,
    sentAtMs: number,
  ): Promise<boolean> {
    const reserved = this.db
      .insert(documentEmails)
      .values({
        operationId,
        kind,
        sentOnDay: day,
        sentAtMs,
        status: "sending",
      })
      .onConflictDoUpdate({
        target: [
          documentEmails.operationId,
          documentEmails.kind,
          documentEmails.sentOnDay,
        ],
        set: { sentAtMs: sql`excluded.sent_at_ms` },
        setWhere: and(
          eq(documentEmails.status, "sending"),
          lt(documentEmails.sentAtMs, sentAtMs - EMAIL_RESERVATION_TIMEOUT_MS),
        ),
      })
      .returning({ id: documentEmails.id })
      .all();
    return reserved.length > 0;
  }

  async confirm(
    operationId: number,
    kind: DocumentKind,
    day: string,
  ): Promise<void> {
    this.db
      .update(documentEmails)
      .set({ status: "sent" })
      .where(sameEmail(operationId, kind, day))
      .run();
  }

  async release(
    operationId: number,
    kind: DocumentKind,
    day: string,
  ): Promise<void> {
    this.db
      .delete(documentEmails)
      .where(
        and(
          sameEmail(operationId, kind, day),
          eq(documentEmails.status, "sending"),
        ),
      )
      .run();
  }

  async lastSentAt(
    operationIds: number[],
  ): Promise<Map<number, DocumentEmailSentAt>> {
    const result = new Map<number, DocumentEmailSentAt>();
    if (operationIds.length === 0) return result;
    const rows = this.db
      .select({
        operationId: documentEmails.operationId,
        kind: documentEmails.kind,
        sentAtMs: max(documentEmails.sentAtMs),
      })
      .from(documentEmails)
      .where(
        and(
          inArray(documentEmails.operationId, operationIds),
          eq(documentEmails.status, "sent"),
        ),
      )
      .groupBy(documentEmails.operationId, documentEmails.kind)
      .all();
    for (const row of rows) {
      if (row.sentAtMs === null) continue;
      const entry = result.get(row.operationId) ?? {};
      entry[row.kind] = row.sentAtMs;
      result.set(row.operationId, entry);
    }
    return result;
  }
}
