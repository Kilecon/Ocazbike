import { Elysia } from "elysia";
import type { ClientAddressResolver } from "../../shared/http/clientAddress";
import { AuthService } from "./application/AuthService";
import { LoginRateLimiter } from "./application/loginRateLimiter";
import type {
  PasswordHasher,
  RefreshSessionRepository,
  UserRepository,
} from "./application/ports";
import { TeamService } from "./application/TeamService";
import type { AuthConfig } from "./infrastructure/config";
import { JwtService } from "./infrastructure/JwtService";
import { appGuard } from "./routes/appGuard";
import { accessControl } from "./routes/authorization";
import { createAuthRoutes } from "./routes/authRoutes";
import { createTeamRoutes } from "./routes/teamRoutes";

export interface AuthModuleDependencies {
  users: UserRepository;
  sessions: RefreshSessionRepository;
  passwords: PasswordHasher;
}

/**
 * Authentication and the shop's accounts. Its access control is what every
 * other module uses to protect its routes.
 */
export function createAuthModule(
  config: AuthConfig,
  dependencies: AuthModuleDependencies,
  clientAddress: ClientAddressResolver,
) {
  const auth = new AuthService(
    dependencies.users,
    dependencies.sessions,
    dependencies.passwords,
    new JwtService(config.jwtSecret),
    config,
    new LoginRateLimiter({
      maxFailures: config.loginRateLimitMaxFailures,
      windowMs: config.loginRateLimitWindowMs,
      lockMs: config.loginRateLimitLockMs,
    }),
  );
  const team = new TeamService(
    dependencies.users,
    dependencies.sessions,
    dependencies.passwords,
  );
  const access = accessControl(auth);
  return {
    access,
    /** Refuses requests not sent by the shop's application. */
    guard: appGuard(config),
    routes: new Elysia({ name: "auth-module" })
      .use(createAuthRoutes(auth, access, config, clientAddress))
      .use(createTeamRoutes(team, access)),
  };
}
