import { type Attributes, type Counter, metrics } from "@opentelemetry/api";
import { DEFAULT_SERVICE_NAME } from "./serviceName";

let meterName = DEFAULT_SERVICE_NAME;

/** Names the meter of the counters created from now on. */
export function useMeter(name: string) {
  meterName = name;
}

/**
 * A counter created on first use, from the meter provider registered by then:
 * counters created at import would stay no-ops once telemetry starts.
 */
function lazyCounter(name: string, description?: string) {
  let counter: Counter | undefined;
  return {
    add(value: number, attributes?: Attributes) {
      counter ??= metrics
        .getMeter(meterName)
        .createCounter(name, { description });
      counter.add(value, attributes);
    },
  };
}

export const requestsCounter = lazyCounter(
  "http_requests_total",
  "Total HTTP requests",
);

export const errorsCounter = lazyCounter("http_errors_total");

export const loginRateLimitBlocksCounter = lazyCounter(
  "auth_login_rate_limit_blocks_total",
  "Login rate-limit lock events by subject type",
);
