import type { AccessControl } from "../auth/routes/authorization";
import type { StoreInformationRepository } from "./application/ports";
import { StoreInformationService } from "./application/StoreInformationService";
import { createStoreInformationRoutes } from "./routes";

/** The shop's identity, printed on quotes and invoices. */
export function createStoreInformationModule(
  repository: StoreInformationRepository,
  access: AccessControl,
) {
  return createStoreInformationRoutes(
    new StoreInformationService(repository),
    access,
  );
}
