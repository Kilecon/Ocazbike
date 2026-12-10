import { Elysia, t } from "elysia";
import {
  optionalPhoneSchema,
  phoneSchema,
} from "../../shared/validation/phone";
import type { AccessControl } from "../auth/routes/authorization";
import type { ClientService } from "./application/ClientService";
import { ClientNotFoundError } from "./domain/errors";

const name = t.String({
  minLength: 1,
  maxLength: 100,
  pattern: String.raw`\S`,
});
const email = t.String({ format: "email", maxLength: 254 });

const clientFields = {
  firstname: name,
  lastname: name,
  email: t.Optional(t.Union([email, t.Literal(""), t.Null()])),
  phonenumber: t.Optional(t.Union([optionalPhoneSchema, t.Null()])),
  address: t.Optional(t.String({ maxLength: 500 })),
  addressComplement: t.Optional(t.String({ maxLength: 200 })),
  identityCardNumber: t.Optional(
    t.Union([t.String({ maxLength: 50 }), t.Null()]),
  ),
  privatenote: t.Optional(t.String({ maxLength: 5000 })),
};

const individualClient = {
  ...clientFields,
  isProfessional: t.Optional(t.Literal(false)),
  siret: t.Optional(t.Null()),
  companyName: t.Optional(t.Null()),
};

const professionalClient = {
  ...clientFields,
  isProfessional: t.Literal(true),
  siret: t.Optional(t.Union([t.String({ maxLength: 32 }), t.Null()])),
  companyName: t.Optional(t.Union([t.String({ maxLength: 200 }), t.Null()])),
};

const clientBody = t.Union([
  t.Object({ ...individualClient, email }),
  t.Object({
    ...individualClient,
    phonenumber: phoneSchema,
  }),
  t.Object({ ...professionalClient, email }),
  t.Object({
    ...professionalClient,
    phonenumber: phoneSchema,
  }),
]);

export function createClientRoutes(
  service: ClientService,
  accessControl: AccessControl,
) {
  return new Elysia({ prefix: "/clients" })
    .use(accessControl)
    .post(
      "/",
      async ({ body, actor, set }) => {
        const client = await service.createClient(body, actor.id);
        set.status = 201;
        return client;
      },
      {
        detail: {
          summary: "Créer un client",
          description:
            "Crée une fiche client. Les téléphones sont validés avec libphonenumber-js : France par défaut, ou indicatif international. Réservé aux administrateurs et sous-administrateurs authentifiés.",
          tags: ["Clients"],
        },
        access: "clients.register",
        body: clientBody,
      },
    )
    .put(
      "/:clientId",
      async ({ body, params, actor }) => {
        const client = await service.updateClient(
          params.clientId,
          body,
          actor.id,
        );
        if (!client) throw new ClientNotFoundError();
        return client;
      },
      {
        access: "clients.edit",
        params: t.Object({ clientId: t.Numeric({ minimum: 1 }) }),
        body: clientBody,
      },
    )
    .get(
      "/:clientId",
      async ({ params }) => {
        const client = await service.getClient(params.clientId);
        if (!client) throw new ClientNotFoundError();
        return client;
      },
      {
        detail: {
          summary: "Récupérer un client",
          description:
            "Retourne les informations d'un client. Réservé aux utilisateurs authentifiés.",
          tags: ["Clients"],
        },
        access: "clients.consult",
        params: t.Object({ clientId: t.Numeric({ minimum: 1 }) }),
      },
    )
    .get(
      "/",
      ({ query }) => {
        return service.listClients({
          page: query.page,
          limit: query.limit,
          search: query.search,
        });
      },
      {
        detail: {
          summary: "Lister les clients",
          description:
            "Liste les clients avec pagination (10 par page par défaut, 50 maximum) et recherche trigramme. La recherche doit contenir au moins un mot de 3 caractères (422 CLIENT_SEARCH_TOO_SHORT sinon) ; elle accepte le prénom et le nom ensemble, dans les deux ordres, sans distinction de casse ni d'accents.",
          tags: ["Clients"],
        },
        access: "clients.consult",
        query: t.Object({
          page: t.Integer({ minimum: 1, default: 1 }),
          limit: t.Numeric({
            minimum: 1,
            maximum: 50,
            multipleOf: 1,
            default: 10,
          }),
          search: t.Optional(t.String({ maxLength: 50 })),
        }),
      },
    );
}
