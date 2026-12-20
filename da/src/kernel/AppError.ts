/**
 * Error exposed to API callers as `{ code, message }` with `statusCode`.
 * The global HTTP error handler translates every subclass the same way.
 */
export abstract class AppError extends Error {
  abstract readonly statusCode: number;
  abstract readonly code: string;
  /** Sent as the `Retry-After` header when defined. */
  readonly retryAfterSeconds?: number;
  /** Extra fields added to the response body next to `code` and `message`. */
  readonly details?: Record<string, unknown>;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}
