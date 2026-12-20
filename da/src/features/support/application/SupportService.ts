import type { AppError } from "../../../kernel/AppError";
import { logger } from "../../../shared/observability/logger";
import {
  SupportNotificationCooldownError,
  SupportNotificationInProgressError,
  SupportRequestClosedError,
  SupportRequestNotFoundError,
} from "../domain/errors";
import type {
  CreateSupportRequestInput,
  SupportRequestRecord,
} from "../domain/supportRequest";
import type {
  NotificationClaimResult,
  SupportNotifier,
  SupportRequestRepository,
} from "./ports";

function refusal(
  claim: Extract<NotificationClaimResult, { claimed: false }>,
): AppError {
  switch (claim.reason) {
    case "not_found":
      return new SupportRequestNotFoundError();
    case "cooldown":
      return new SupportNotificationCooldownError(claim.retryAt);
    case "closed":
      return new SupportRequestClosedError();
    case "in_progress":
      return new SupportNotificationInProgressError(claim.retryAt);
  }
}

/** Support requests raised by the shop and relayed to the maintainers. */
export class SupportService {
  constructor(
    private readonly requests: SupportRequestRepository,
    private readonly notifier: SupportNotifier,
  ) {}

  list(input: Parameters<SupportRequestRepository["listPage"]>[0]) {
    return this.requests.listPage(input);
  }

  async open(input: CreateSupportRequestInput) {
    const request = await this.requests.create(input);
    logger.info(
      {
        event: "support_request.created",
        reference: request.reference,
        type: request.type,
        actorId: input.createdByUserId,
      },
      "Support request created",
    );
    const claim = await this.requests.claimNotification(request.id, new Date());
    if (!claim.claimed) {
      throw new Error(
        `Could not claim Discord notification for request ${request.id}`,
      );
    }
    return this.notify(claim.request);
  }

  /** Closes a handled request, or reopens it. */
  async setStatus(id: number, status: "pending" | "closed") {
    const updated = await this.requests.setStatus(id, status);
    if (!updated) {
      throw new SupportRequestNotFoundError();
    }
    const { createdByUserId: _createdByUserId, ...response } = updated;
    return response;
  }

  /** Retries a failed notification, or reminds the maintainers after a day. */
  async renotify(id: number) {
    const claim = await this.requests.claimNotification(id, new Date());
    if (!claim.claimed) throw refusal(claim);
    return this.notify(claim.request);
  }

  private async notify(request: SupportRequestRecord) {
    let status: "sent" | "failed" = "sent";
    try {
      await this.notifier.notify(request);
    } catch (error) {
      status = "failed";
      logger.error(
        {
          event: "support_request.discord_notification_failed",
          reference: request.reference,
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
        "Support request Discord notification failed",
      );
    }
    const updated = await this.requests.completeNotification(
      request.id,
      status,
      new Date(),
    );
    const { createdByUserId: _createdByUserId, ...response } = updated;
    return { ...response, discordNotification: status };
  }
}
