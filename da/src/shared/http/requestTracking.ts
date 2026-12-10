import { Elysia } from "elysia";
import { logger } from "../observability/logger";
import { requestsCounter } from "../observability/metrics";
import type { ClientAddressResolver } from "./clientAddress";
import type { RequestRateLimiter } from "./RequestRateLimiter";

/** Query strings may hold personal data, such as searched client names. */
export const pathOf = (request: Request) => new URL(request.url).pathname;

/** Counts and logs every request, then applies the per-client rate limit. */
export function requestTracking(
  rateLimiter: RequestRateLimiter,
  clientAddress: ClientAddressResolver,
) {
  // onRequest hooks run before routing, for every request of the app.
  return new Elysia({ name: "request-tracking" }).onRequest(
    ({ request, server }) => {
      requestsCounter.add(1);
      logger.info({ method: request.method, path: pathOf(request) });
      rateLimiter.assertAllowed(clientAddress(request, server));
    },
  );
}
