import { AppError } from "../../../kernel/AppError";

export class SupportRequestNotFoundError extends AppError {
  readonly statusCode = 404;
  readonly code = "SUPPORT_REQUEST_NOT_FOUND";

  constructor() {
    super("Support request not found.");
  }
}

export class SupportRequestClosedError extends AppError {
  readonly statusCode = 409;
  readonly code = "SUPPORT_REQUEST_CLOSED";

  constructor() {
    super("Notifications cannot be sent for a closed request.");
  }
}

/** Maintainers are reminded of a request at most once a day. */
export class SupportNotificationCooldownError extends AppError {
  readonly statusCode = 429;
  readonly code = "SUPPORT_NOTIFICATION_COOLDOWN";
  override readonly details: { retryAt?: string };

  constructor(retryAt?: string) {
    super("This request was already notified in the last 24 hours.");
    this.details = { retryAt };
  }
}

export class SupportNotificationInProgressError extends AppError {
  readonly statusCode = 409;
  readonly code = "SUPPORT_NOTIFICATION_IN_PROGRESS";
  override readonly details: { retryAt?: string };

  constructor(retryAt?: string) {
    super("A notification is already being sent for this request.");
    this.details = { retryAt };
  }
}
