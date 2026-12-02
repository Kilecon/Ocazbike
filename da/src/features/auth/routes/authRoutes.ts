import { Elysia, t } from "elysia";
import type { ClientAddressResolver } from "../../../shared/http/clientAddress";
import type { AuthService } from "../application/AuthService";
import type { SessionSettings } from "../application/ports";
import { AuthenticationError } from "../domain/errors";
import type { AuthTokens } from "../domain/model";
import type { AccessControl } from "./authorization";
import {
  accessCookie,
  clearAuthCookies,
  REFRESH_COOKIE_NAME,
  readCookie,
  refreshCookie,
} from "./cookies";

export function createAuthRoutes(
  service: AuthService,
  accessControl: AccessControl,
  config: Pick<
    SessionSettings,
    "accessTokenTtlSeconds" | "refreshTokenTtlSeconds"
  > & {
    /** Cookies are only sent over HTTPS. */
    secureCookies: boolean;
  },
  clientAddress: ClientAddressResolver,
) {
  const withAuthCookies = (
    set: { headers: Record<string, string | number | string[] | undefined> },
    tokens: AuthTokens,
  ) => {
    set.headers["set-cookie"] = [
      accessCookie(
        tokens.accessToken,
        config.accessTokenTtlSeconds,
        config.secureCookies,
      ),
      refreshCookie(
        tokens.refreshToken,
        config.refreshTokenTtlSeconds,
        config.secureCookies,
      ),
    ];
    // Both tokens only travel in HttpOnly cookies.
    const {
      accessToken: _accessToken,
      refreshToken: _refreshToken,
      ...body
    } = tokens;
    return body;
  };
  const tokenFrom = (request: Request, bodyToken?: string) =>
    readCookie(request, REFRESH_COOKIE_NAME) ?? bodyToken ?? "";

  const auth = new Elysia({ prefix: "/auth" })
    .use(accessControl)
    .post(
      "/login",
      async ({ body, request, server, set }) =>
        withAuthCookies(
          set,
          await service.login(body.email, body.password, {
            userAgent: request.headers.get("User-Agent") ?? undefined,
            ip: clientAddress(request, server),
          }),
        ),
      {
        detail: {
          summary: "Connexion utilisateur",
          description:
            "Authentifie un utilisateur avec son email et mot de passe.",
          tags: ["Auth"],
        },
        body: t.Object({
          email: t.String({ format: "email" }),
          password: t.String({ minLength: 1 }),
        }),
      },
    )
    .post(
      "/refresh",
      async ({ body, request, set }) =>
        withAuthCookies(
          set,
          await service.refresh(tokenFrom(request, body?.refreshToken), {
            userAgent: request.headers.get("User-Agent") ?? undefined,
          }),
        ),
      {
        detail: {
          summary: "Rafraîchir les tokens",
          description:
            "Utilise le refreshToken pour générer un nouveau accessToken.",
          tags: ["Auth"],
        },
        body: t.Optional(
          t.Object({
            refreshToken: t.Optional(t.String({ minLength: 1 })),
          }),
        ),
      },
    )
    .post(
      "/logout",
      async ({ body, request, set }) => {
        try {
          const refreshToken = tokenFrom(request, body?.refreshToken);
          if (refreshToken) await service.logout(refreshToken);
        } catch (error) {
          // An expired or invalid token must still lead to a cleared cookie.
          if (!(error instanceof AuthenticationError)) throw error;
        }
        set.headers["set-cookie"] = clearAuthCookies(config.secureCookies);
        set.status = 204;
      },
      {
        detail: {
          summary: "Déconnexion utilisateur",
          description: "Invalide la session et supprime le refreshToken.",
          tags: ["Auth"],
        },
        body: t.Optional(
          t.Object({
            refreshToken: t.Optional(t.String({ minLength: 1 })),
          }),
        ),
      },
    )
    .get("/me", ({ actor }) => service.me(actor.id), {
      detail: {
        summary: "Récupérer l'utilisateur connecté",
        description:
          "Retourne les informations de l'utilisateur actuellement authentifié.",
        tags: ["Auth"],
      },
      access: "own-account",
    })
    .post(
      "/change-password",
      async ({ actor, body, request, set }) => {
        withAuthCookies(
          set,
          await service.changePassword(
            actor.id,
            body.currentPassword,
            body.password,
            { userAgent: request.headers.get("User-Agent") ?? undefined },
          ),
        );
        set.status = 204;
      },
      {
        detail: {
          summary: "Changer le mot de passe initial",
          description:
            "Change le mot de passe de l'utilisateur connecté (obligatoire à la première connexion). Toutes ses sessions sont révoquées ; la session courante reçoit de nouveaux cookies.",
          tags: ["Auth"],
        },
        body: t.Object({
          currentPassword: t.String({ minLength: 1 }),
          password: t.String({
            maxLength: 256,
            description: "Nouveau mot de passe (minimum 12 caractères)",
            examples: ["NewSecurePassword123"],
          }),
        }),
        access: "own-account",
      },
    );

  return auth;
}
