import { context, trace } from "@opentelemetry/api";
import pino from "pino";
import { DEFAULT_SERVICE_NAME, serviceName } from "./serviceName";

/** Logs at `info` level until the entry point configures it. */
let activeServiceName = DEFAULT_SERVICE_NAME;
const streams = pino.multistream([{ level: "trace", stream: process.stdout }]);
let fileLoggingConfigured = false;
export const logger = pino(
  {
    level: "info",
    base: {},
    redact: [
      "password",
      "token",
      "authorization",
      "cookie",
      "req.headers.authorization",
      "req.headers.cookie",
    ],
    mixin: () => {
      const span = trace.getSpan(context.active())?.spanContext();
      return {
        service: activeServiceName,
        ...(span ? { trace_id: span.traceId, span_id: span.spanId } : {}),
      };
    },
  },
  streams,
);

export function configureLogger(env: Record<string, string | undefined>) {
  activeServiceName = serviceName(env);
  logger.level = env.LOG_LEVEL ?? "info";
  if (env.LOG_FILE && !fileLoggingConfigured) {
    streams.add({
      level: "trace",
      stream: pino.destination({ dest: env.LOG_FILE, mkdir: true, sync: true }),
    });
    fileLoggingConfigured = true;
  }
}
