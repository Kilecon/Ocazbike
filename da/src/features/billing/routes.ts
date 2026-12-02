import { Elysia, t } from "elysia";
import type { AccessControl } from "../auth/routes/authorization";
import type { OperationQueries } from "./application/OperationQueries";
import type { OperationWorkflow } from "./application/OperationWorkflow";
import {
  OPERATION_STATUSES,
  OPERATION_TYPES,
  PAYMENT_METHODS,
} from "./domain/vocabulary";

const datePattern = String.raw`^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(Z|[+-]\d{2}:\d{2})$`;
const lineSchema = t.Object({
  description: t.String({ minLength: 1, maxLength: 500 }),
  quantity: t.String({ pattern: String.raw`^\d+(?:\.\d{1,3})?$` }),
  unitPrice: t.String({ pattern: String.raw`^-?\d+(?:\.\d{1,2})?$` }),
  vatRate: t.String({ pattern: String.raw`^\d+(?:\.\d{1,2})?$` }),
  discount: t.Optional(t.String({ pattern: String.raw`^\d+(?:\.\d{1,2})?$` })),
  total: t.Optional(t.String({ pattern: String.raw`^-?\d+(?:\.\d{1,2})?$` })),
});
const operationFields = {
  date: t.String({ pattern: datePattern }),
  comment: t.Optional(t.String({ maxLength: 2000 })),
  serviceStartAt: t.Optional(t.String({ pattern: datePattern })),
  serviceEndAt: t.Optional(t.String({ pattern: datePattern })),
  lines: t.Optional(t.Array(lineSchema, { maxItems: 100 })),
};
const idParams = t.Object({ id: t.Integer({ minimum: 1 }) });
const typeSchema = t.Union(OPERATION_TYPES.map((type) => t.Literal(type)));

const documentKindSchema = t.Union([t.Literal("quote"), t.Literal("invoice")]);

export function createBillingOperationRoutes(
  workflow: OperationWorkflow,
  queries: OperationQueries,
  accessControl: AccessControl,
) {
  return new Elysia({ prefix: "/operations" })
    .use(accessControl)
    .get("/counts", () => queries.countActive(), {
      access: "operations.manage",
      detail: {
        summary: "Compter les dossiers par type et statut",
        description:
          "Retourne pour repair, sale, purchase et rental les nombres de dossiers pending, in_progress et payment_pending, y compris les compteurs à zéro. Agrégation globale indépendante de la pagination, sans données client ni documents.",
        tags: ["Facturation"],
      },
    })
    .get(
      "/",
      ({ query }) =>
        queries.list({
          clientId: query.clientId,
          type: query.type,
          statuses: query.status
            ? OPERATION_STATUSES.filter((status) =>
                query.status?.split(",").includes(status),
              )
            : undefined,
          search: query.search,
          page: query.page,
          limit: query.limit,
        }),
      {
        detail: {
          summary: "Lister les dossiers de facturation",
          description:
            "Liste les dossiers paginés avec filtres facultatifs par type et statut. La recherche client doit contenir au moins un mot de 3 caractères (422 CLIENT_SEARCH_TOO_SHORT sinon). Les lignes sont limitées à description et quantity. Le client contient uniquement firstname, lastname et email ; les documents sont limités à leurs métadonnées. closedAt est la date de refus du devis ou de paiement de la facture (null sinon). Pour tous les types, les dates de prestation saisies sont prioritaires dans serviceStartAt/serviceEndAt ; à défaut, ces champs reprennent la date du dossier et closedAt. Chaque document indique emailSentAt, la date du dernier envoi par courriel (null si jamais envoyé). Toutes les dates sont en millisecondes UTC entières. Aucun paymentStatus n'est renvoyé.",
          tags: ["Facturation"],
        },
        access: "operations.manage",
        query: t.Object({
          clientId: t.Optional(t.Integer({ minimum: 1 })),
          type: t.Optional(typeSchema),
          status: t.Optional(
            t.String({
              pattern: `^(${OPERATION_STATUSES.join("|")})(,(${OPERATION_STATUSES.join("|")}))*$`,
              maxLength: 150,
            }),
          ),
          search: t.Optional(t.String({ minLength: 1, maxLength: 100 })),
          page: t.Integer({ minimum: 1, default: 1 }),
          limit: t.Integer({ minimum: 1, maximum: 50, default: 20 }),
        }),
      },
    )
    .post(
      "/",
      async ({ body, set }) => {
        const operation = await workflow.open(body);
        set.status = 201;
        return operation;
      },
      {
        detail: {
          summary: "Créer un dossier de facturation",
          description:
            "Crée un dossier avec ses lignes. Une location exige une période prévue complète. Tout dossier sans devis démarre en cours ; createQuote=true génère le devis chiffré et passe en attente. Un devis à 0 EUR est automatiquement accepté et le dossier démarre en cours ; la facture sera créée et réglée automatiquement à la fin du dossier. unitPrice est hors taxe. Le total TTC de chaque ligne est calculé par le serveur (quantity × unitPrice × (1 + vatRate/100), arrondi au centime) ; un total envoyé est ignoré. Les remises sont des lignes à prix négatif ; le total du dossier ne peut pas être négatif. Devis et factures sont numérotés sans trou par année civile (Europe/Paris), par exemple FAC202600042. sendQuoteEmail=true envoie le devis en PDF au courriel du client ; le résultat est renvoyé dans email (status sent ou failed avec code) sans annuler la création.",
          tags: ["Facturation"],
        },
        access: "operations.manage",
        body: t.Object({
          clientId: t.Integer({ minimum: 1 }),
          createQuote: t.Optional(t.Boolean()),
          sendQuoteEmail: t.Optional(t.Boolean()),
          type: typeSchema,
          ...operationFields,
        }),
      },
    )
    .get("/:id", ({ params }) => queries.get(params.id), {
      detail: {
        summary: "Récupérer un dossier de facturation",
        description:
          "Retourne les lignes, les données client et les snapshots devis/facture déchiffrés, avec emailSentAt (dernier envoi par courriel ou null).",
        tags: ["Facturation"],
      },
      access: "operations.manage",
      params: idParams,
    })
    .post("/:id/accept", ({ params }) => workflow.acceptQuote(params.id), {
      access: "operations.manage",
      params: idParams,
      detail: {
        summary: "Accepter un devis",
        description:
          "Accepte un devis en attente, actualise son statut sans réécrire le JSON et démarre directement le dossier.",
        tags: ["Facturation"],
      },
    })
    .post("/:id/reject", ({ params }) => workflow.rejectQuote(params.id), {
      access: "operations.manage",
      params: idParams,
      detail: {
        summary: "Refuser un devis",
        description: "Refuse un devis en attente et annule le dossier.",
        tags: ["Facturation"],
      },
    })
    .post("/:id/complete", ({ params }) => workflow.complete(params.id), {
      access: "operations.manage",
      params: idParams,
      detail: {
        summary: "Terminer une opération",
        description:
          "Termine un dossier en cours, avec devis accepté ou sans devis, et crée automatiquement la facture dans la même transaction. Si le montant est non nul, la facture reste à régler et le dossier passe en attente de paiement ; à 0 EUR, la facture est automatiquement réglée. La période prévue de location reste inchangée.",
        tags: ["Facturation"],
      },
    })
    .post(
      "/:id/pay",
      ({ params, body }) =>
        workflow.recordPayment(params.id, body.method, {
          sendInvoiceEmail: body.sendInvoiceEmail,
        }),
      {
        access: "operations.manage",
        params: idParams,
        body: t.Object({
          method: t.Union(PAYMENT_METHODS.map((method) => t.Literal(method))),
          sendInvoiceEmail: t.Optional(t.Boolean()),
        }),
        detail: {
          summary: "Enregistrer un paiement",
          description:
            "Enregistre le mode de paiement d'une facture à régler et marque le dossier payé. sendInvoiceEmail=true envoie la facture acquittée en PDF au courriel du client ; le résultat est renvoyé dans email (status sent ou failed avec code) sans annuler le paiement.",
          tags: ["Facturation"],
        },
      },
    )
    .post(
      "/:id/emails",
      ({ params, body }) => workflow.sendDocument(params.id, body.kind),
      {
        access: "operations.manage",
        params: idParams,
        body: t.Object({ kind: documentKindSchema }),
        detail: {
          summary: "Envoyer un devis ou une facture par courriel",
          description:
            "Envoie le document (PDF) au courriel actuel du client. Un seul envoi par document et par jour (Europe/Paris). Erreurs : 404 DOCUMENT_NOT_FOUND, 422 CLIENT_EMAIL_MISSING, 429 EMAIL_ALREADY_SENT_TODAY, 503 EMAIL_NOT_CONFIGURED, 502 EMAIL_DELIVERY_FAILED.",
          tags: ["Facturation"],
        },
      },
    );
}
