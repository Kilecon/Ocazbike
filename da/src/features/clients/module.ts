import type { AccessControl } from "../auth/routes/authorization";
import { ClientService } from "./application/ClientService";
import type { ClientRepository } from "./application/ports";
import { createClientRoutes } from "./routes";

/** The shop's clients, their encrypted details and their search. */
export function createClientsModule(
  clients: ClientRepository,
  access: AccessControl,
) {
  return createClientRoutes(new ClientService(clients), access);
}
