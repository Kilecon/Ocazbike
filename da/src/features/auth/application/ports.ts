/**
 * Ports of the auth feature: what its use cases need from the outside,
 * implemented by adapters wired in app.ts.
 */
import type {
  AccessTokenClaims,
  RefreshTokenClaims,
  User,
  UserRole,
} from "../domain/model";

export type UserStatus = "all" | "active" | "inactive";
export type UserCounts = Record<UserStatus, number>;

export interface UserRepository {
  findByEmail(email: string): Promise<User | null>;
  findById(id: number): Promise<User | null>;
  create(user: Omit<User, "id">): Promise<User>;
  /** Also sets whether the user must change this password at next sign-in. */
  updatePassword(
    id: number,
    passwordHash: string,
    timestamp?: number,
    mustChangePassword?: boolean,
  ): Promise<void>;
  setRole(id: number, role: UserRole, timestamp?: number): Promise<void>;
  setActive(id: number, isActive: boolean, timestamp?: number): Promise<void>;
  list(
    activeOnly?: boolean,
    limit?: number,
    offset?: number,
    status?: UserStatus,
  ): Promise<Omit<User, "passwordHash">[]>;
  countByStatus(): Promise<UserCounts>;
  recordLogin(id: number, timestamp?: number): Promise<void>;
  recordLogout(id: number, timestamp?: number): Promise<void>;
}

/** Rotated sessions are kept this long, even once expired, to detect token replay. */
export const REVOKED_SESSION_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export interface RefreshSession {
  id: string;
  userId: number;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  userAgent: string | null;
}

export interface RefreshSessionRepository {
  create(session: RefreshSession): Promise<void>;
  findById(id: string): Promise<RefreshSession | null>;
  revoke(id: string, revokedAt?: Date): Promise<void>;
  revokeAllForUser(userId: number): Promise<void>;
  /** Removes every session of a user: their tokens are simply unknown afterwards. */
  deleteAllForUser(userId: number): Promise<void>;
  delete(id: string): Promise<void>;
  limitActiveSessions(userId: number, maxActive: number): Promise<void>;
}

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  compare(password: string, passwordHash: string): Promise<boolean>;
}

/** Signs and verifies the tokens of a session. */
export interface TokenService {
  signAccessToken(userId: number, expiresIn: number): Promise<string>;
  signRefreshToken(
    userId: number,
    expiresIn: number,
  ): Promise<{ token: string; claims: RefreshTokenClaims }>;
  verifyAccessToken(token: string): Promise<AccessTokenClaims>;
  /** `expiredToleranceSeconds` accepts expired tokens, to detect replays. */
  verifyRefreshToken(
    token: string,
    now?: number,
    expiredToleranceSeconds?: number,
  ): Promise<RefreshTokenClaims>;
}

/** Lifetimes and limits of sessions. */
export interface SessionSettings {
  accessTokenTtlSeconds: number;
  refreshTokenTtlSeconds: number;
  maxSessionsPerUser: number;
}
