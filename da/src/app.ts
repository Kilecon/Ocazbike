import { createApp } from "./appFactory";
import { ensureBootstrapAdmin } from "./features/auth/application/bootstrapAdmin";
import { BcryptPasswordHasher } from "./features/auth/infrastructure/BcryptPasswordHasher";
import { loadAuthConfig } from "./features/auth/infrastructure/config";
import {
  DrizzleRefreshSessionRepository,
  DrizzleUserRepository,
} from "./features/auth/infrastructure/DrizzleAuthRepositories";
import { DrizzleDocumentEmailLog } from "./features/billing/infrastructure/DrizzleDocumentEmailLog";
import { DrizzleOperationRepository } from "./features/billing/infrastructure/DrizzleOperationRepository";
import { DrizzleClientRepository } from "./features/clients/infrastructure/DrizzleClientRepository";
import { DrizzleStoreInformationRepository } from "./features/store-information/infrastructure/DrizzleStoreInformationRepository";
import { DiscordSupportNotifier } from "./features/support/infrastructure/DiscordSupportNotifier";
import { DrizzleSupportRequestRepository } from "./features/support/infrastructure/DrizzleSupportRequestRepository";
import { prepareDatabase } from "./prepareDatabase";
import type { Environment } from "./shared/config/secrets";
import { DataProtector } from "./shared/crypto/DataProtector";
import { TrustedProxies } from "./shared/http/clientAddress";
import { RequestRateLimiter } from "./shared/http/RequestRateLimiter";
import { createMailer } from "./shared/mail/SmtpMailer";
import { logger } from "./shared/observability/logger";
import { startTelemetry } from "./shared/observability/telemetry";
import { GotenbergPdfRenderer } from "./shared/pdf/GotenbergPdfRenderer";

const PURGE_INTERVAL_MS = 60 * 60 * 1000;
const DEFAULT_CORS_ORIGIN = "http://localhost:3111";

function optionalNumber(value: string | undefined): number | undefined {
  return value?.trim() ? Number(value) : undefined;
}

/** The application configured by `env`, as resolved by the entry point. */
export async function createServerApp(env: Environment) {
  const config = loadAuthConfig(env);
  const dataProtector = DataProtector.fromEnvironment(env.ENCRYPTION_KEY);
  const { db, sqlite } = await prepareDatabase(env);

  const users = new DrizzleUserRepository(db, dataProtector);
  const passwords = new BcryptPasswordHasher(config.bcryptRounds);
  await ensureBootstrapAdmin(users, passwords, env);

  const sessions = new DrizzleRefreshSessionRepository(db);
  const purgeExpiredSessions = () =>
    sessions.deleteExpired().catch((error) => logger.error(error));
  await purgeExpiredSessions();
  const purgeTimer = setInterval(purgeExpiredSessions, PURGE_INTERVAL_MS);
  purgeTimer.unref();

  const clients = new DrizzleClientRepository(db, dataProtector);
  const storeInformation = new DrizzleStoreInformationRepository(
    db,
    dataProtector,
  );
  const app = createApp(
    config,
    {
      users,
      sessions,
      passwords,
      billing: {
        operations: new DrizzleOperationRepository(db, dataProtector, clients),
        emailLog: new DrizzleDocumentEmailLog(db),
        mailer: createMailer(env),
        pdfRenderer: new GotenbergPdfRenderer(env.GOTENBERG_URL),
        issuer: storeInformation,
      },
      clients,
      support: {
        requests: new DrizzleSupportRequestRepository(db, dataProtector),
        notifier: new DiscordSupportNotifier(env.DISCORD_WEBHOOK_URL),
      },
      storeInformation,
    },
    {
      telemetry: startTelemetry(env),
      clientAddress: new TrustedProxies(env.TRUSTED_PROXIES).resolver(),
      requestRateLimiter: new RequestRateLimiter({
        maxRequests: optionalNumber(env.REQUEST_RATE_LIMIT_MAX_REQUESTS),
        windowMs: optionalNumber(env.REQUEST_RATE_LIMIT_WINDOW_MS),
      }),
      corsOrigins: (env.CORS_ORIGIN ?? DEFAULT_CORS_ORIGIN)
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean),
      maxBodyBytes: optionalNumber(env.MAX_BODY_BYTES),
      apiDocumentation: env.NODE_ENV === "development",
    },
  );

  return {
    app,
    close() {
      clearInterval(purgeTimer);
      sqlite.close();
    },
  };
}
