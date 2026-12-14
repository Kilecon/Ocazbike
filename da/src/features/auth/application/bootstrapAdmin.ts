import { isValidEmail } from "../../../shared/validation/email";
import { MIN_PASSWORD_LENGTH, normalizeEmail } from "../domain/model";
import type { PasswordHasher, UserRepository } from "./ports";

const DEFAULT_ADMIN_EMAIL = "admin@example.com";

/**
 * Creates the initial administrator once. An existing account is left as
 * administrators made it: it is never promoted or reactivated again.
 */
export async function ensureBootstrapAdmin(
  users: UserRepository,
  passwords: PasswordHasher,
  env: Record<string, string | undefined>,
): Promise<void> {
  const email = normalizeEmail(
    env.BOOTSTRAP_ADMIN_EMAIL?.trim() || DEFAULT_ADMIN_EMAIL,
  );
  if (!isValidEmail(email)) {
    throw new Error("BOOTSTRAP_ADMIN_EMAIL must be a valid email address");
  }
  if (await users.findByEmail(email)) return;

  const password = env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(
      `BOOTSTRAP_ADMIN_PASSWORD must contain at least ${MIN_PASSWORD_LENGTH} characters to create the initial administrator`,
    );
  }

  const timestampMs = Date.now();
  await users.create({
    email,
    firstname: "Admin",
    lastname: "Admin",
    passwordHash: await passwords.hash(password),
    role: "Admin",
    isActive: true,
    mustChangePassword: true,
    lastLoginAtEpochMs: null,
    createdAtEpochMs: timestampMs,
    updatedAtEpochMs: timestampMs,
  });
}
