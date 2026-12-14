import { isValidEmail } from "../../../shared/validation/email";
import {
  DuplicateUserError,
  ForbiddenRoleError,
  InvalidEmailError,
  InvalidUserDataError,
  UserAlreadyActivatedError,
  UserAlreadyDeactivatedError,
  UserNotFoundError,
} from "../domain/errors";
import {
  assertValidPassword,
  type ManagedUser,
  normalizeEmail,
  type PublicUser,
  parseRole,
  toPublicUser,
} from "../domain/model";
import type {
  PasswordHasher,
  RefreshSessionRepository,
  UserRepository,
  UserStatus,
} from "./ports";

/**
 * The shop's accounts, managed by administrators. Administrators never act on
 * their own account here, so that an administrator always remains.
 */
export class TeamService {
  constructor(
    private readonly users: UserRepository,
    private readonly sessions: RefreshSessionRepository,
    private readonly passwords: PasswordHasher,
  ) {}

  async createUser(input: {
    email: string;
    firstname: string;
    lastname: string;
    password: string;
    role?: string;
  }): Promise<PublicUser> {
    const email = normalizeEmail(input.email);
    if (!isValidEmail(email)) {
      throw new InvalidEmailError();
    }
    if (!input.firstname.trim() || !input.lastname.trim()) {
      throw new InvalidUserDataError();
    }
    assertValidPassword(input.password);
    const role = parseRole(input.role ?? "Subadmin");
    if (await this.users.findByEmail(email)) throw new DuplicateUserError();
    const timestampMs = Date.now();
    const user = await this.users.create({
      email,
      firstname: input.firstname.trim(),
      lastname: input.lastname.trim(),
      passwordHash: await this.passwords.hash(input.password),
      role,
      isActive: true,
      mustChangePassword: true,
      lastLoginAtEpochMs: null,
      createdAtEpochMs: timestampMs,
      updatedAtEpochMs: timestampMs,
    });
    return toPublicUser(user);
  }

  async listUsers(
    activeOnly = true,
    page = 1,
    limit = 10,
    status?: UserStatus,
  ): Promise<ManagedUser[]> {
    const users = await this.users.list(
      activeOnly,
      limit,
      (page - 1) * limit,
      status,
    );
    return users.map((user) => ({
      id: user.id,
      email: user.email,
      firstname: user.firstname,
      lastname: user.lastname,
      role: user.role,
      isActive: user.isActive,
      mustChangePassword: user.mustChangePassword,
      lastLoginAtEpochMs: user.lastLoginAtEpochMs,
      createdAtEpochMs: user.createdAtEpochMs,
      updatedAtEpochMs: user.updatedAtEpochMs,
    }));
  }

  countUsers() {
    return this.users.countByStatus();
  }

  async deactivateUser(userId: number, actorId: number): Promise<void> {
    this.assertNotSelf(userId, actorId);
    const user = await this.users.findById(userId);
    if (!user) throw new UserNotFoundError();
    if (!user.isActive) throw new UserAlreadyDeactivatedError();
    await this.users.setActive(userId, false, Date.now());
    await this.sessions.revokeAllForUser(userId);
  }

  async activateUser(userId: number, actorId: number): Promise<void> {
    this.assertNotSelf(userId, actorId);
    const user = await this.users.findById(userId);
    if (!user) throw new UserNotFoundError();
    if (user.isActive) throw new UserAlreadyActivatedError();
    await this.users.setActive(userId, true, Date.now());
  }

  /** Changing one's own role is refused, so an administrator always remains. */
  async changeRole(userId: number, role: string, actorId: number) {
    this.assertNotSelf(userId, actorId);
    const newRole = parseRole(role);
    const user = await this.users.findById(userId);
    if (!user) throw new UserNotFoundError();
    await this.users.setRole(userId, newRole, Date.now());
  }

  /**
   * Sets a temporary password, to be changed at next sign-in, and signs the
   * user out everywhere. Users change their own password themselves.
   */
  async resetPassword(userId: number, password: string, actorId: number) {
    this.assertNotSelf(userId, actorId);
    assertValidPassword(password);
    const user = await this.users.findById(userId);
    if (!user) throw new UserNotFoundError();
    await this.users.updatePassword(
      userId,
      await this.passwords.hash(password),
      Date.now(),
      true,
    );
    await this.sessions.deleteAllForUser(userId);
  }

  private assertNotSelf(userId: number, actorId: number): void {
    if (userId === actorId) {
      throw new ForbiddenRoleError();
    }
  }
}
