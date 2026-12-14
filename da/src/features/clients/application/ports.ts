/** Ports of the clients feature, implemented by its adapters. */
import type { ClientData, ClientRecord } from "../domain/client";

export interface ClientPage {
  clients: ClientRecord[];
  page: number;
  limit: number;
  total: number;
}

export interface ClientRepository {
  create(data: ClientData, actorUserId: number): Promise<ClientRecord>;
  getById(id: number): Promise<ClientRecord | null>;
  update(
    id: number,
    data: ClientData,
    actorUserId: number,
  ): Promise<ClientRecord | null>;
  listPage(input: {
    page: number;
    limit: number;
    search?: string;
  }): Promise<ClientPage>;
}
