import { Elysia } from "elysia";
import { ForbiddenAppError } from "../domain/errors";

/** Only the shop's application may call the API, besides health and docs. */
export function appGuard(config: { appId: string }) {
  return new Elysia({ name: "app-guard" }).onRequest(({ request }) => {
    const { pathname } = new URL(request.url);
    if (pathname === "/health" || pathname.startsWith("/docs")) return;
    if (request.headers.get("X-App-Id") !== config.appId) {
      throw new ForbiddenAppError();
    }
  });
}
