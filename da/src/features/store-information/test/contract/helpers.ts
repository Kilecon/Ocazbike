import { createApp } from "../../../../appFactory";
import { signTestAccessToken } from "../../../../tests-helpers/authCookies";
import type {
  PasswordHasher,
  RefreshSessionRepository,
  UserRepository,
} from "../../../auth/application/ports";
import type { User } from "../../../auth/domain/model";
import { loadAuthConfig } from "../../../auth/infrastructure/config";
import type { StoreInformationRepository } from "../../application/ports";
import {
  EMPTY_STORE_INFORMATION,
  type StoreInformation,
} from "../../domain/storeInformation";

const config = loadAuthConfig({
  JWT_SECRET: "store-information-contract-secret-123456",
  SPA_APP_ID: "store-information-contract-spa",
});

const admin: User = {
  id: 1,
  email: "admin@example.test",
  firstname: "Store",
  lastname: "Admin",
  passwordHash: "unused",
  role: "Admin",
  isActive: true,
  mustChangePassword: false,
  lastLoginAtEpochMs: null,
  createdAtEpochMs: 1,
  updatedAtEpochMs: 1,
};

const subadmin: User = { ...admin, id: 2, role: "Subadmin" };

class ContractUsers implements UserRepository {
  async findByEmail() {
    return null;
  }

  async findById(id: number) {
    return [admin, subadmin].find((user) => user.id === id) ?? null;
  }

  async create(): Promise<User> {
    throw new Error("Contract test does not create users");
  }

  async updatePassword(): Promise<void> {
    throw new Error("Contract test does not update passwords");
  }

  async setRole(): Promise<void> {
    throw new Error("Contract test does not update roles");
  }

  async setActive(): Promise<void> {
    throw new Error("Contract test does not update active status");
  }

  async list(): Promise<Omit<User, "passwordHash">[]> {
    throw new Error("Contract test does not list users");
  }

  async countByStatus(): Promise<{
    all: number;
    active: number;
    inactive: number;
  }> {
    throw new Error("Contract test does not count users");
  }

  async recordLogin(): Promise<void> {
    throw new Error("Contract test does not record login");
  }

  async recordLogout(): Promise<void> {
    throw new Error("Contract test does not record logout");
  }
}

class ContractSessions implements RefreshSessionRepository {
  async create(): Promise<void> {
    throw new Error("Contract test does not create sessions");
  }

  async findById() {
    return null;
  }

  async revoke(): Promise<void> {
    throw new Error("Contract test does not revoke sessions");
  }

  async revokeAllForUser(): Promise<void> {
    throw new Error("Contract test does not revoke sessions");
  }

  async delete(): Promise<void> {
    throw new Error("Contract test does not delete sessions");
  }

  async deleteAllForUser(): Promise<void> {
    throw new Error("Contract test does not delete sessions");
  }

  async limitActiveSessions(): Promise<void> {
    throw new Error("Contract test does not limit sessions");
  }
}

class ContractStoreInformation implements StoreInformationRepository {
  value = { ...EMPTY_STORE_INFORMATION };

  async get() {
    return { ...this.value };
  }

  async update(information: StoreInformation) {
    this.value = information;
    return { ...information };
  }

  async initialize(): Promise<void> {
    throw new Error("Contract test does not seed store information");
  }
}

const passwords: PasswordHasher = {
  hash: async () => "unused",
  compare: async () => false,
};

export function createHarness() {
  const users = new ContractUsers();
  const repository = new ContractStoreInformation();
  const app = createApp(config, {
    users,
    sessions: new ContractSessions(),
    passwords,
    storeInformation: repository,
  });

  const request = (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set("X-App-Id", config.appId);
    if (init.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    return app.handle(
      new Request(`http://localhost${path}`, { ...init, headers }),
    );
  };

  return {
    request,
    repository,
    adminAuthorization: `access_token=${signTestAccessToken(config.jwtSecret, admin.id, 60)}`,
    subadminAuthorization: `access_token=${signTestAccessToken(config.jwtSecret, subadmin.id, 60)}`,
    json: (body: unknown) => ({ body: JSON.stringify(body) }),
  };
}
