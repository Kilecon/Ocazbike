import { createApp } from "../../../../appFactory";
import { signTestAccessToken } from "../../../../tests-helpers/authCookies";
import {
  InMemoryRefreshSessionRepository,
  InMemoryUserRepository,
  makeContractUser,
} from "../../../../tests-helpers/inMemoryAuthRepositories";
import { jsonBody as json } from "../../../../tests-helpers/jsonBody";
import { createTestRequest } from "../../../../tests-helpers/testRequest";
import { loadAuthConfig } from "../../../auth/infrastructure/config";
import type { ClientRepository } from "../../application/ports";
import type { ClientData, ClientRecord } from "../../domain/client";

const config = loadAuthConfig({
  JWT_SECRET: "c".repeat(32), // NOSONAR -- test-only JWT secret
  SPA_APP_ID: "clients-contract-spa",
  BCRYPT_ROUNDS: "4",
});

class ContractClients implements ClientRepository {
  readonly values: ClientRecord[] = [];

  async create(data: ClientData, actorUserId: number) {
    const timestamp = Date.now();
    const client: ClientRecord = {
      id: this.values.length + 1,
      ...data,
      modifiedByUserId: actorUserId,
      lastModificationMs: timestamp,
      createdAtMs: timestamp,
    };
    this.values.push(client);
    return client;
  }

  async update(id: number, data: ClientData, actorUserId: number) {
    const index = this.values.findIndex((client) => client.id === id);
    if (index < 0) return null;

    const previous = this.values[index];
    const updated = await this.create(data, actorUserId);
    this.values.pop();
    const result = {
      ...updated,
      id,
      createdAtMs: previous.createdAtMs,
      lastModificationMs: Math.max(Date.now(), previous.lastModificationMs + 1),
    };
    this.values[index] = result;
    return result;
  }

  async getById(id: number) {
    return this.values.find((client) => client.id === id) ?? null;
  }

  async listPage(input: { page: number; limit: number; search?: string }) {
    const search = input.search?.normalize("NFKD").toLowerCase().trim();
    const filtered = this.values.filter((client) => {
      if (!search) return true;
      return [
        client.firstname,
        client.lastname,
        client.email,
        client.phonenumber,
        client.address ?? "",
        client.addressComplement ?? "",
        client.privatenote ?? "",
        client.siret ?? "",
        client.companyName ?? "",
      ].some((value) => value.normalize("NFKD").toLowerCase().includes(search));
    });
    const offset = (input.page - 1) * input.limit;
    return {
      clients: filtered.slice(offset, offset + input.limit),
      page: input.page,
      limit: input.limit,
      total: filtered.length,
    };
  }
}

export function createHarness() {
  const users = new InMemoryUserRepository(
    [
      makeContractUser(1, "Admin"),
      makeContractUser(2, "Subadmin"),
      makeContractUser(3, "Subadmin", false),
    ],
    { defaultActiveOnly: true },
  );
  const clients = new ContractClients();
  const app = createApp(config, {
    users,
    sessions: new InMemoryRefreshSessionRepository(),
    passwords: {
      hash: async (value) => value,
      compare: async (value, hash) => value === hash,
    },
    clients,
  });

  const request = createTestRequest(app, config.appId);

  const authorization = (userId = 1) =>
    `access_token=${signTestAccessToken(config.jwtSecret, userId, config.accessTokenTtlSeconds)}`;
  return { clients, json, request, authorization, users };
}
