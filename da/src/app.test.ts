import { describe, expect, it } from "bun:test";
import { createApp } from "./appFactory";
import type {
  RefreshSession,
  RefreshSessionRepository,
  UserRepository,
} from "./features/auth/application/ports";
import type { User } from "./features/auth/domain/model";
import { BcryptPasswordHasher } from "./features/auth/infrastructure/BcryptPasswordHasher";
import { loadAuthConfig } from "./features/auth/infrastructure/config";
import { TrustedProxies } from "./shared/http/clientAddress";
import { RequestRateLimiter } from "./shared/http/RequestRateLimiter";

const config = loadAuthConfig({
  JWT_SECRET: "a".repeat(32),
  SPA_APP_ID: "app-test-spa",
});

const notUsed = async (): Promise<never> => {
  throw new Error("Repository should not be called by the CORS preflight");
};

const users: UserRepository = {
  findByEmail: (_email: string): Promise<User | null> => notUsed(),
  findById: (_id: number): Promise<User | null> => notUsed(),
  create: (_user: Omit<User, "id">): Promise<User> => notUsed(),
  updatePassword: (_id: number, _hash: string): Promise<void> => notUsed(),
  setRole: (_id, _role, _timestamp): Promise<void> => notUsed(),
  setActive: (_id, _active, _timestamp): Promise<void> => notUsed(),
  list: (_activeOnly, _limit, _offset): ReturnType<UserRepository["list"]> =>
    notUsed(),
  countByStatus: () => notUsed(),
  recordLogin: (_id, _timestamp): Promise<void> => notUsed(),
  recordLogout: (_id, _timestamp): Promise<void> => notUsed(),
};

const sessions: RefreshSessionRepository = {
  create: (_session: RefreshSession): Promise<void> => notUsed(),
  findById: (_id: string): Promise<RefreshSession | null> => notUsed(),
  revoke: (_id, _revokedAt): Promise<void> => notUsed(),
  revokeAllForUser: (_userId: number): Promise<void> => notUsed(),
  delete: (_id: string): Promise<void> => notUsed(),
  deleteAllForUser: (_userId: number): Promise<void> => notUsed(),
  limitActiveSessions: (_userId, _maxActive): Promise<void> => notUsed(),
};

const app = createApp(config, {
  users,
  sessions,
  passwords: new BcryptPasswordHasher(config.bcryptRounds),
});

describe("application CORS", () => {
  it("allows the SPA CORS preflight request", async () => {
    const response = await app.handle(
      new Request("http://localhost/auth/login", {
        method: "OPTIONS",
        headers: {
          Origin: "http://localhost:3111",
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "X-App-Id, Authorization",
        },
      }),
    );

    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(
      "http://localhost:3111",
    );
  });
});

describe("application rate limiting", () => {
  it("limits requests across routes and returns Retry-After", async () => {
    const limitedApp = createApp(
      config,
      {
        users,
        sessions,
        passwords: new BcryptPasswordHasher(config.bcryptRounds),
      },
      {
        requestRateLimiter: new RequestRateLimiter({
          maxRequests: 1,
          windowMs: 60_000,
          now: () => 10_000,
        }),
      },
    );

    const firstResponse = await limitedApp.handle(
      new Request("http://localhost/health", {
        headers: { "X-App-Id": config.appId },
      }),
    );
    const secondResponse = await limitedApp.handle(
      new Request("http://localhost/health", {
        headers: { "X-App-Id": config.appId },
      }),
    );

    expect(firstResponse.status).toBe(200);
    expect(secondResponse.status).toBe(429);
    expect(secondResponse.headers.get("Retry-After")).toBe("60");
    expect(await secondResponse.json()).toEqual({
      code: "TOO_MANY_REQUESTS",
      message: "Too many requests, try again later",
    });
  });
});

describe("application client addresses", () => {
  it("limits each client behind a trusted proxy separately", async () => {
    const proxies = new TrustedProxies("10.0.0.0/8");
    const limitedApp = createApp(
      config,
      {
        users,
        sessions,
        passwords: new BcryptPasswordHasher(config.bcryptRounds),
      },
      {
        requestRateLimiter: new RequestRateLimiter({ maxRequests: 1 }),
        clientAddress: (request) =>
          proxies.clientAddress(
            "10.0.0.2",
            request.headers.get("X-Forwarded-For"),
          ),
      },
    );
    const from = (address: string) =>
      limitedApp.handle(
        new Request("http://localhost/health", {
          headers: { "X-App-Id": config.appId, "X-Forwarded-For": address },
        }),
      );

    expect((await from("203.0.113.1")).status).toBe(200);
    expect((await from("203.0.113.2")).status).toBe(200);
    expect((await from("203.0.113.1")).status).toBe(429);
  });
});

describe("application errors", () => {
  it("never sends internal error messages", async () => {
    const failingApp = createApp(config, {
      users,
      sessions,
      passwords: new BcryptPasswordHasher(config.bcryptRounds),
    }).get("/boom", () => {
      throw new Error("Failed to run the query 'SELECT secret'");
    });
    const headers = { "X-App-Id": config.appId };

    const failure = await failingApp.handle(
      new Request("http://localhost/boom", { headers }),
    );
    expect(failure.status).toBe(500);
    expect(await failure.json()).toEqual({
      code: "INTERNAL_ERROR",
      message: "Internal server error",
    });
    const missing = await failingApp.handle(
      new Request("http://localhost/missing", { headers }),
    );
    expect(missing.status).toBe(404);
    expect(await missing.json()).toMatchObject({ code: "NOT_FOUND" });
  });
});
