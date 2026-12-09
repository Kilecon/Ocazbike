import pino from "pino";
import { DEFAULT_SERVICE_NAME, serviceName } from "./serviceName";

/** Logs at `info` level until the entry point configures it. */
let activeServiceName = DEFAULT_SERVICE_NAME;
export const logger = pino({
  level: "info",
  base: {},
  mixin: () => ({ service: activeServiceName }),
});

export function configureLogger(env: Record<string, string | undefined>) {
  activeServiceName = serviceName(env);
  logger.level = env.LOG_LEVEL ?? "info";
}
