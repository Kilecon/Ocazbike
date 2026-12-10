import { Elysia, t } from "elysia";
import type { AccessControl } from "../auth/routes/authorization";
import type { SupportService } from "./application/SupportService";

export function createSupportRoutes(
  support: SupportService,
  accessControl: AccessControl,
) {
  return new Elysia({ prefix: "/support" })
    .use(accessControl)
    .get(
      "/",
      ({ query }) =>
        support.list({
          page: query.page,
          limit: query.limit,
          type: query.type,
          status: query.status,
        }),
      {
        detail: {
          summary: "Lister les demandes de support",
          description:
            "Liste les demandes de support avec pagination et filtres facultatifs par type et statut (Admin seulement).",
          tags: ["Support", "Admin"],
        },
        query: t.Object({
          page: t.Integer({ minimum: 1, default: 1 }),
          limit: t.Integer({ minimum: 1, maximum: 50, default: 10 }),
          type: t.Optional(
            t.Union([t.Literal("SR"), t.Literal("INC"), t.Literal("BUG")]),
          ),
          status: t.Optional(
            t.Union([
              t.Literal("created"),
              t.Literal("pending"),
              t.Literal("closed"),
            ]),
          ),
        }),
        access: "support.manage",
      },
    )
    .post(
      "/",
      async ({ body, actor, set }) => {
        const created = await support.open({
          ...body,
          createdByUserId: actor.id,
        });
        set.status = 201;
        return created;
      },
      {
        access: "support.manage",
        body: t.Object({
          type: t.Union([t.Literal("SR"), t.Literal("INC"), t.Literal("BUG")]),
          title: t.String({
            minLength: 1,
            maxLength: 200,
            pattern: String.raw`\S`,
          }),
          description: t.String({
            minLength: 1,
            maxLength: 5000,
            pattern: String.raw`\S`,
          }),
        }),
      },
    )
    .patch(
      "/:id/status",
      ({ params, body }) => support.setStatus(params.id, body.status),
      {
        detail: {
          summary: "Changer le statut d'une demande de support",
          description:
            "Clôture une demande traitée (closed) ou la rouvre (pending). Une demande close ne peut plus être notifiée (Admin seulement).",
          tags: ["Support", "Admin"],
        },
        params: t.Object({ id: t.Integer({ minimum: 1 }) }),
        body: t.Object({
          status: t.Union([t.Literal("pending"), t.Literal("closed")]),
        }),
        access: "support.manage",
      },
    )
    .post("/:id/notification", ({ params }) => support.renotify(params.id), {
      detail: {
        summary: "Renvoyer une notification de support",
        description:
          "Réessaie après un échec ou renvoie une notification si la précédente date d'au moins 24 heures (Admin seulement).",
        tags: ["Support", "Admin"],
      },
      params: t.Object({ id: t.Integer({ minimum: 1 }) }),
      access: "support.manage",
    });
}
