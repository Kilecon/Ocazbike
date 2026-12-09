import { cors } from "@elysiajs/cors";
import { type AnyElysia, Elysia } from "elysia";
import type { AuthConfig } from "./features/auth/infrastructure/config";
import {
  type AuthModuleDependencies,
  createAuthModule,
} from "./features/auth/module";
import {
  type BillingModuleDependencies,
  createBillingModule,
} from "./features/billing/module";
import type { ClientRepository } from "./features/clients/application/ports";
import { createClientsModule } from "./features/clients/module";
import type { StoreInformationRepository } from "./features/store-information/application/ports";
import { createStoreInformationModule } from "./features/store-information/module";
import {
  createSupportModule,
  type SupportModuleDependencies,
} from "./features/support/module";
import { apiDocumentation } from "./shared/http/apiDocumentation";
import {
  type ClientAddressResolver,
  TrustedProxies,
} from "./shared/http/clientAddress";
import { httpErrors } from "./shared/http/errors";
import { healthRoutes } from "./shared/http/health";
import { RequestRateLimiter } from "./shared/http/RequestRateLimiter";
import { requestTracking } from "./shared/http/requestTracking";
import { utf8 } from "./shared/http/utf8";

/**
 * Authentication is always mounted. Every other module is mounted only when
 * provided, and then with all its collaborators: nothing falls back silently.
 */
export interface AppDependencies extends AuthModuleDependencies {
  billing?: BillingModuleDependencies;
  clients?: ClientRepository;
  support?: SupportModuleDependencies;
  storeInformation?: StoreInformationRepository;
}

export interface AppOptions {
  requestRateLimiter?: RequestRateLimiter;
  /** Address of the client behind the request; the connection by default. */
  clientAddress?: ClientAddressResolver;
  /** Origins allowed to call the API with credentials. */
  corsOrigins?: string[];
  /** Serves the OpenAPI documentation, for development only. */
  apiDocumentation?: boolean;
  /** Largest JSON request body accepted, in bytes. */
  maxBodyBytes?: number;
  /** Traces requests, see `startTelemetry`; none by default. */
  telemetry?: AnyElysia;
}

/** The HTTP application: cross-cutting concerns, then every feature module. */
export function createApp(
  config: AuthConfig,
  dependencies: AppDependencies,
  options: AppOptions = {},
) {
  const clientAddress =
    options.clientAddress ?? new TrustedProxies().resolver();
  const auth = createAuthModule(config, dependencies, clientAddress);
  const { access } = auth;

  const app = new Elysia()
    .use(
      cors({
        origin: options.corsOrigins ?? ["http://localhost:3111"],
        allowedHeaders: ["Content-Type", "X-App-Id"],
        credentials: true,
      }),
    )
    .use(options.telemetry ?? new Elysia({ name: "no-telemetry" }))
    .use(utf8(options.maxBodyBytes))
    .use(
      requestTracking(
        options.requestRateLimiter ?? new RequestRateLimiter(),
        clientAddress,
      ),
    )
    .use(httpErrors)
    .use(apiDocumentation(options.apiDocumentation ?? false))
    .use(auth.guard)
    .use(healthRoutes)
    .use(auth.routes);

  if (dependencies.billing) {
    app.use(createBillingModule(dependencies.billing, access));
  }
  if (dependencies.clients) {
    app.use(createClientsModule(dependencies.clients, access));
  }
  if (dependencies.support) {
    app.use(createSupportModule(dependencies.support, access));
  }
  if (dependencies.storeInformation) {
    app.use(
      createStoreInformationModule(dependencies.storeInformation, access),
    );
  }
  return app;
}
