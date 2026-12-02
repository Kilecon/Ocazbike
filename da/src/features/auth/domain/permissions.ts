import { ForbiddenRoleError, PasswordChangeRequiredError } from "./errors";
import type { User, UserRole } from "./model";

const EVERYONE = ["Admin", "Subadmin"] as const satisfies readonly UserRole[];
const ADMIN = ["Admin"] as const satisfies readonly UserRole[];

/** What each role may do in the shop. */
const PERMISSIONS = {
  /** Open operations, decide quotes, complete them, record payments, send documents. */
  "operations.manage": EVERYONE,
  "clients.consult": EVERYONE,
  "clients.register": EVERYONE,
  "clients.edit": ADMIN,
  /** Shop identity printed on quotes and invoices. */
  "store.manage": ADMIN,
  "support.manage": ADMIN,
  /** Shop accounts: list, create, activate and deactivate them. */
  "team.manage": ADMIN,
} as const satisfies Record<string, readonly UserRole[]>;

export type Permission = keyof typeof PERMISSIONS;

/**
 * Access required by a route: a permission, or only being signed in.
 * "own-account" stays available while the initial password change is pending.
 */
export type Access = Permission | "signed-in" | "own-account";

export function can(role: UserRole, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly UserRole[]).includes(role);
}

/** Refuses an active user the `access` they are not allowed. */
export function assertAccess(user: User, access: Access): void {
  if (user.mustChangePassword && access !== "own-account") {
    throw new PasswordChangeRequiredError();
  }
  if (
    access !== "signed-in" &&
    access !== "own-account" &&
    !can(user.role, access)
  ) {
    throw new ForbiddenRoleError();
  }
}
