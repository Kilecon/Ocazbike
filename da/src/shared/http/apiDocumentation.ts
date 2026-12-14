import { openapi } from "@elysiajs/openapi";
import { Elysia } from "elysia";
import { API_DOCUMENTATION } from "../documentation/api-documentation";

/** OpenAPI documentation and its Scalar UI, served in development only. */
export function apiDocumentation(enabled: boolean) {
  const plugin = new Elysia({ name: "api-documentation" });
  if (!enabled) return plugin;
  return plugin.use(
    openapi({
      path: API_DOCUMENTATION.openapi.path,
      exclude: { paths: API_DOCUMENTATION.openapi.excludedPaths },
      scalar: API_DOCUMENTATION.openapi.scalar,
      documentation: {
        info: API_DOCUMENTATION.info,
        tags: API_DOCUMENTATION.tags,
        components: API_DOCUMENTATION.components,
      },
    } as Parameters<typeof openapi>[0]),
  );
}
