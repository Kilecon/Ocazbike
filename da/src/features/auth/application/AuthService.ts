import { createHash } from "node:crypto";
import {
  InvalidAuthTokenError,
  InvalidCredentialsError,
  InvalidCurrentPasswordError,
} from "../domain/errors";
import {
  type AuthTokens,
  assertValidPassword,
  type CurrentUser,
  normalizeEmail,
  type PublicUser,
  toPublicUser,
  type User,
} from "../domain/model";
import { type Access, assertAccess } from "../domain/permissions";
import { LoginRateLimiter } from "./loginRateLimiter";
import {
  type PasswordHasher,
  REVOKED_SESSION_RETENTION_MS,
  type RefreshSessionRepository,
  type SessionSettings,
  type TokenService,
  type UserRepository,
} from "./ports";

export interface AuthRequestMetadata {
  userAgent?: string;
  ip?: string;
}

// Lets two tabs refresh the same token concurrently without being treated as theft.
const REUSE_GRACE_MS = 10_000;
// Compared when the email is unknown, so the response time does not reveal it.
const UNKNOWN_USER_PASSWORD = "unknown-user-password";

/** Signing in and out, sessions, and the signed-in user's own account. */
export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly sessions: RefreshSessionRepository,
    private readonly passwords: PasswordHasher,
    private readonly jwt: TokenService,
    private readonly config: SessionSettings,
    private readonly loginLimiter = new LoginRateLimiter(),
  ) {}

  private unknownUserHash?: Promise<string>;

  async login(
    email: string,
    password: string,
    metadata: AuthRequestMetadata = {},
  ): Promise<AuthTokens> {
    const normalizedEmail = normalizeEmail(email);
    const ip = metadata.ip ?? "unknown";
    this.loginLimiter.assertAllowed(normalizedEmail, ip);

    const user = await this.users.findByEmail(normalizedEmail);
    this.unknownUserHash ??= this.passwords.hash(UNKNOWN_USER_PASSWORD);
    const passwordHash = user?.passwordHash ?? (await this.unknownUserHash);
    const passwordMatches = await this.passwords.compare(
      password,
      passwordHash,
    );
    if (!user?.isActive || !passwordMatches) {
      this.loginLimiter.recordFailure(normalizedEmail, ip);
      throw new InvalidCredentialsError();
    }
    this.loginLimiter.recordSuccess(normalizedEmail);

    await this.users.recordLogin(user.id, Date.now());
    return this.issueTokens(toPublicUser(user), metadata);
  }

  async refresh(
    refreshToken: string,
    metadata: AuthRequestMetadata = {},
  ): Promise<AuthTokens> {
    // Expired tokens are accepted here only so a replayed rotated token can still be detected.
    const claims = await this.jwt.verifyRefreshToken(
      refreshToken,
      undefined,
      REVOKED_SESSION_RETENTION_MS / 1000,
    );
    const session = await this.sessions.findById(claims.jti);

    if (!session) {
      throw new InvalidAuthTokenError();
    }

    if (session.revokedAt) {
      // Replaying a rotated token outside the grace window suggests theft.
      if (Date.now() - session.revokedAt.getTime() > REUSE_GRACE_MS) {
        await this.sessions.revokeAllForUser(session.userId);
      }
      throw new InvalidAuthTokenError();
    }

    if (
      claims.exp * 1000 <= Date.now() ||
      session.expiresAt.getTime() <= Date.now()
    ) {
      throw new InvalidAuthTokenError();
    }

    if (session.tokenHash !== hashToken(refreshToken)) {
      throw new InvalidAuthTokenError();
    }

    const user = await this.users.findById(Number(claims.sub));
    if (!user?.isActive) {
      throw new InvalidAuthTokenError();
    }

    await this.sessions.revoke(session.id);
    return this.issueTokens(toPublicUser(user), metadata);
  }

  async logout(refreshToken: string): Promise<void> {
    const claims = await this.jwt.verifyRefreshToken(refreshToken);
    await this.sessions.delete(claims.jti);
    await this.users.recordLogout(Number(claims.sub), Date.now());
  }

  /** The active user behind an access token, allowed `access`. */
  async authorize(accessToken: string, access: Access): Promise<User> {
    const claims = await this.jwt.verifyAccessToken(accessToken);
    const user = await this.users.findById(Number(claims.sub));
    if (!user?.isActive) throw new InvalidAuthTokenError();
    assertAccess(user, access);
    return user;
  }

  async me(userId: number): Promise<CurrentUser> {
    const user = await this.users.findById(userId);
    if (!user?.isActive) {
      throw new InvalidAuthTokenError();
    }
    return {
      email: user.email,
      firstname: user.firstname,
      lastname: user.lastname,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
      lastLoginAtEpochMs: user.lastLoginAtEpochMs,
    };
  }

  /** Signs every session out, then opens a new one for the caller. */
  async changePassword(
    userId: number,
    currentPassword: string,
    password: string,
    metadata: AuthRequestMetadata = {},
  ): Promise<AuthTokens> {
    const user = await this.users.findById(userId);
    if (!user?.isActive) {
      throw new InvalidAuthTokenError();
    }
    if (!(await this.passwords.compare(currentPassword, user.passwordHash))) {
      throw new InvalidCurrentPasswordError();
    }
    assertValidPassword(password);
    await this.users.updatePassword(
      userId,
      await this.passwords.hash(password),
      Date.now(),
    );
    // Deleted, not revoked: replaying an old token must not look like theft,
    // which would also revoke the session opened below.
    await this.sessions.deleteAllForUser(userId);
    const updated = await this.users.findById(userId);
    if (!updated) throw new InvalidAuthTokenError();
    return this.issueTokens(toPublicUser(updated), metadata);
  }

  private async issueTokens(
    user: PublicUser,
    metadata: AuthRequestMetadata,
  ): Promise<AuthTokens> {
    const { token: refreshToken, claims: refreshClaims } =
      await this.jwt.signRefreshToken(
        user.id,
        this.config.refreshTokenTtlSeconds,
      );

    await this.sessions.create({
      id: refreshClaims.jti,
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(refreshClaims.exp * 1000),
      revokedAt: null,
      userAgent: metadata.userAgent ?? null,
    });
    await this.sessions.limitActiveSessions(
      user.id,
      this.config.maxSessionsPerUser,
    );

    return {
      accessToken: await this.jwt.signAccessToken(
        user.id,
        this.config.accessTokenTtlSeconds,
      ),
      refreshToken,
      expiresIn: this.config.accessTokenTtlSeconds,
      user,
    };
  }
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
