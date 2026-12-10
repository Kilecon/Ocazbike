import { AppError } from "../../../kernel/AppError";

/** The operation requested by the shop is not valid as described. */
export class BillingOperationInputError extends AppError {
  readonly statusCode: number = 400;

  constructor(
    message: string,
    readonly code: string = "INVALID_OPERATION_INPUT",
  ) {
    super(message);
  }
}

export class QuoteWithoutLinesError extends BillingOperationInputError {
  constructor() {
    super(
      "Creating a quote requires at least one billing line",
      "INVALID_QUOTE",
    );
  }
}

/** Rentals need a period; any period needs both its start and end. */
export class IncompleteServicePeriodError extends BillingOperationInputError {
  constructor() {
    super("A complete service period is required", "INVALID_SERVICE_PERIOD");
  }
}

/** The requested step does not follow the operation lifecycle. */
export class BillingWorkflowConflictError extends AppError {
  readonly statusCode = 409;
  readonly code = "INVALID_OPERATION_TRANSITION";
}

export class OperationNotFoundError extends AppError {
  readonly statusCode = 404;
  readonly code = "OPERATION_NOT_FOUND";

  constructor() {
    super("Operation not found");
  }
}

export class ClientNotFoundError extends AppError {
  readonly statusCode = 404;
  readonly code = "CLIENT_NOT_FOUND";

  constructor() {
    super("Client not found");
  }
}

export type BillingEmailErrorCode =
  | "DOCUMENT_NOT_FOUND"
  | "CLIENT_EMAIL_MISSING"
  | "EMAIL_ALREADY_SENT_TODAY"
  | "EMAIL_NOT_CONFIGURED"
  | "EMAIL_DELIVERY_FAILED";

const ERROR_STATUS: Record<BillingEmailErrorCode, number> = {
  DOCUMENT_NOT_FOUND: 404,
  CLIENT_EMAIL_MISSING: 422,
  EMAIL_ALREADY_SENT_TODAY: 429,
  EMAIL_NOT_CONFIGURED: 503,
  EMAIL_DELIVERY_FAILED: 502,
};

export class BillingEmailError extends AppError {
  readonly statusCode: number;

  constructor(
    readonly code: BillingEmailErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "BillingEmailError";
    this.statusCode = ERROR_STATUS[code];
  }
}
