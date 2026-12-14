import { InvalidPasswordError, InvalidRoleError } from "./errors";

export const USER_ROLES = ["Admin", "Subadmin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export interface User {
  id: number;
  email: string;
  firstname: string;
  lastname: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAtEpochMs: number | null;
  createdAtEpochMs: number;
  updatedAtEpochMs: number;
}

export interface PublicUser {
  id: number;
  email: string;
  firstname: string;
  lastname: string;
  role: UserRole;
  isActive: boolean;
  mustChangePassword: boolean;
}

export interface CurrentUser {
  email: string;
  firstname: string;
  lastname: string;
  role: UserRole;
  mustChangePassword: boolean;
  lastLoginAtEpochMs: number | null;
}

export interface ManagedUser {
  id: number;
  email: string;
  firstname: string;
  lastname: string;
  role: UserRole;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAtEpochMs: number | null;
  createdAtEpochMs: number;
  updatedAtEpochMs: number;
}

export interface AccessTokenClaims {
  sub: string;
  type: "access";
  exp: number;
}

export interface RefreshTokenClaims {
  sub: string;
  type: "refresh";
  jti: string;
  exp: number;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: PublicUser;
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    firstname: user.firstname,
    lastname: user.lastname,
    role: user.role,
    isActive: user.isActive,
    mustChangePassword: user.mustChangePassword,
  };
}

export const MIN_PASSWORD_LENGTH = 12;

export function assertValidPassword(password: string): void {
  if (password.length < MIN_PASSWORD_LENGTH) throw new InvalidPasswordError();
}

export function parseRole(role: string): UserRole {
  const known = USER_ROLES.find((candidate) => candidate === role);
  if (!known) throw new InvalidRoleError();
  return known;
}

/** Emails identify accounts whatever their case and surrounding spaces. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
