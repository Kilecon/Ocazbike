export const DEFAULT_SERVICE_NAME = "elysia-api";

/** Name under which logs, traces and metrics of the API are reported. */
export function serviceName(env: Record<string, string | undefined>) {
  return env.OTEL_SERVICE_NAME ?? DEFAULT_SERVICE_NAME;
}
