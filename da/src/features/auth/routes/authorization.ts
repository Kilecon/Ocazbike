import { Elysia } from "elysia";
import type { AuthService } from "../application/AuthService";
import { AuthenticationError } from "../domain/errors";
import type { Access } from "../domain/permissions";
import { ACCESS_COOKIE_NAME, readCookie } from "./cookies";

/**
 * Adds the `access` route option. A route declaring it is only reached by an
 * allowed user, available to its handler as `actor`.
 */
export function accessControl(auth: Pick<AuthService, "authorize">) {
  return new Elysia().macro({
    access: (access: Access) => ({
      resolve: async ({ request }) => {
        const token = readCookie(request, ACCESS_COOKIE_NAME);
        if (!token) throw new AuthenticationError();
        return { actor: await auth.authorize(token, access) };
      },
    }),
  });
}

export type AccessControl = ReturnType<typeof accessControl>;
