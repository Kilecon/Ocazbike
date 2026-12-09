import type { AccessControl } from "../auth/routes/authorization";
import type {
  SupportNotifier,
  SupportRequestRepository,
} from "./application/ports";
import { SupportService } from "./application/SupportService";
import { createSupportRoutes } from "./routes";

export interface SupportModuleDependencies {
  requests: SupportRequestRepository;
  notifier: SupportNotifier;
}

/** Support requests raised by the shop and relayed to the maintainers. */
export function createSupportModule(
  dependencies: SupportModuleDependencies,
  access: AccessControl,
) {
  return createSupportRoutes(
    new SupportService(dependencies.requests, dependencies.notifier),
    access,
  );
}
