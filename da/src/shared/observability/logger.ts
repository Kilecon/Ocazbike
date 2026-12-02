import pino from "pino";
import { DEFAULT_SERVICE_NAME, serviceName } from "./serviceName";

function createLogger(level: string, service: string) {
  return pino({ level, base: { service } });
}

/** Logs at `info` level until the entry point configures it. */
export let logger = createLogger("info", DEFAULT_SERVICE_NAME);

export function configureLogger(env: Record<string, string | undefined>) {
  logger = createLogger(env.LOG_LEVEL ?? "info", serviceName(env));
}
