import { Elysia, t } from "elysia";
import type { TeamService } from "../application/TeamService";
import type { AccessControl } from "./authorization";

/** The shop's accounts, managed by administrators. */
export function createTeamRoutes(
  team: TeamService,
  accessControl: AccessControl,
) {
  return new Elysia()
    .use(accessControl)
    .get(
      "/users",
      ({ query }) =>
        team.listUsers(query.activeOnly, query.page, query.limit, query.status),
      {
        detail: {
          summary: "Lister les utilisateurs",
          description:
            "Liste les utilisateurs avec pagination (10 par page par défaut, 50 maximum), actifs par défaut. Le paramètre status (all, active ou inactive) prime sur activeOnly (Admin seulement).",
          tags: ["Users", "Admin"],
        },
        query: t.Object({
          activeOnly: t.BooleanString({ default: true }),
          status: t.Optional(
            t.Union([
              t.Literal("all"),
              t.Literal("active"),
              t.Literal("inactive"),
            ]),
          ),
          page: t.Numeric({ minimum: 1, multipleOf: 1, default: 1 }),
          limit: t.Numeric({
            minimum: 1,
            maximum: 50,
            multipleOf: 1,
            default: 10,
          }),
        }),
        access: "team.manage",
      },
    )
    .get("/users/counts", () => team.countUsers(), {
      detail: {
        summary: "Compter les utilisateurs par statut",
        tags: ["Users", "Admin"],
      },
      access: "team.manage",
    })
    .post(
      "/users",
      ({ body, set }) => {
        set.status = 201;
        return team.createUser(body);
      },
      {
        detail: {
          summary: "Créer un nouvel utilisateur",
          description:
            "Crée un nouvel utilisateur avec les informations fournies (Admin seulement).",
          tags: ["Users", "Admin"],
        },
        // Formats are checked by the service, which reports precise error codes.
        body: t.Object({
          firstname: t.String({ maxLength: 100 }),
          lastname: t.String({ maxLength: 100 }),
          email: t.String({ maxLength: 254 }),
          password: t.String({
            maxLength: 256,
            description: "Mot de passe initial (minimum 12 caractères)",
          }),
          role: t.Optional(
            t.String({
              maxLength: 20,
              description: "Admin ou Subadmin (Subadmin par défaut)",
            }),
          ),
        }),
        access: "team.manage",
      },
    )
    .patch(
      "/users/:id/deactivate",
      async ({ params, actor, set }) => {
        await team.deactivateUser(Number(params.id), actor.id);
        set.status = 204;
      },
      {
        detail: {
          summary: "Désactiver un utilisateur",
          description:
            "Désactive un utilisateur et invalide toutes ses sessions (Admin seulement).",
          tags: ["Users", "Admin"],
        },
        params: t.Object({
          id: t.Numeric({ minimum: 1 }),
        }),
        access: "team.manage",
      },
    )
    .patch(
      "/users/:id/role",
      async ({ params, body, actor, set }) => {
        await team.changeRole(params.id, body.role, actor.id);
        set.status = 204;
      },
      {
        detail: {
          summary: "Changer le rôle d'un utilisateur",
          description:
            "Passe un autre utilisateur Admin ou Subadmin ; son propre rôle ne peut pas être changé (Admin seulement).",
          tags: ["Users", "Admin"],
        },
        params: t.Object({ id: t.Numeric({ minimum: 1 }) }),
        body: t.Object({ role: t.String({ maxLength: 20 }) }),
        access: "team.manage",
      },
    )
    .post(
      "/users/:id/password",
      async ({ params, body, actor, set }) => {
        await team.resetPassword(params.id, body.password, actor.id);
        set.status = 204;
      },
      {
        detail: {
          summary: "Réinitialiser le mot de passe d'un utilisateur",
          description:
            "Définit un mot de passe temporaire (minimum 12 caractères) que l'utilisateur devra changer à sa prochaine connexion, et ferme toutes ses sessions (Admin seulement).",
          tags: ["Users", "Admin"],
        },
        params: t.Object({ id: t.Numeric({ minimum: 1 }) }),
        body: t.Object({ password: t.String({ maxLength: 256 }) }),
        access: "team.manage",
      },
    )
    .patch(
      "/users/:id/activate",
      async ({ params, actor, set }) => {
        await team.activateUser(Number(params.id), actor.id);
        set.status = 204;
      },
      {
        detail: {
          summary: "Réactiver un utilisateur",
          description: "Réactive un compte utilisateur (Admin seulement).",
          tags: ["Users", "Admin"],
        },
        params: t.Object({
          id: t.Numeric({ minimum: 1 }),
        }),
        access: "team.manage",
      },
    );
}
