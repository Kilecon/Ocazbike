import { trace } from "@opentelemetry/api";
import { Elysia, ParseError, ValidationError } from "elysia";
import { AppError } from "../../kernel/AppError";
import { logger } from "../observability/logger";
import { errorsCounter } from "../observability/metrics";
import { pathOf } from "./requestTracking";
import { JSON_UTF8 } from "./utf8";

export function jsonError(
  status: number,
  code: string,
  message: string,
  headers: Record<string, string> = {},
  details: Record<string, unknown> = {},
): Response {
  return new Response(JSON.stringify({ code, message, ...details }), {
    status,
    headers: { "Content-Type": JSON_UTF8, ...headers },
  });
}

function describe(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error) ?? String(error);
  } catch {
    return String(error);
  }
}

/**
 * Answers every error as `{ code, message }`. `AppError`s carry their own
 * status; anything else is logged and answered with a generic 500, as its
 * message may hold internal details (SQL, stored data).
 */
export const httpErrors = new Elysia({ name: "http-errors" }).onError(
  { as: "global" },
  ({ code, error, request }) => {
    errorsCounter.add(1);
    if (error instanceof AppError) {
      return jsonError(
        error.statusCode,
        error.code,
        error.message,
        error.retryAfterSeconds === undefined
          ? {}
          : { "Retry-After": String(error.retryAfterSeconds) },
        error.details,
      );
    }
    if (error instanceof ValidationError || error instanceof ParseError) {
      return jsonError(400, "BAD_REQUEST", "Invalid request data");
    }
    if (code === "NOT_FOUND") {
      return jsonError(404, "NOT_FOUND", "Not found");
    }
    const span = trace.getActiveSpan()?.spanContext();
    logger.error({
      method: request.method,
      path: pathOf(request),
      traceId: span?.traceId,
      spanId: span?.spanId,
      message: describe(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    return jsonError(500, "INTERNAL_ERROR", "Internal server error");
  },
);
