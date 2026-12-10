import { Elysia, t } from "elysia";
import { optionalPhoneSchema } from "../../shared/validation/phone";
import type { AccessControl } from "../auth/routes/authorization";
import type { StoreInformationService } from "./application/StoreInformationService";

const optionalEmail = t.Union([
  t.String({ format: "email", maxLength: 254 }),
  t.Literal(""),
]);

const storeInformationBody = t.Object({
  name: t.String({ maxLength: 120 }),
  address: t.String({ maxLength: 500 }),
  phone: optionalPhoneSchema,
  secondaryPhone: t.Optional(optionalPhoneSchema),
  email: optionalEmail,
  siret: t.String({ maxLength: 32 }),
  apeCode: t.String({ maxLength: 20 }),
  vatNumber: t.String({ maxLength: 32 }),
  bankName: t.String({ maxLength: 120 }),
  iban: t.String({ maxLength: 64 }),
  bic: t.String({ maxLength: 32 }),
});

export function createStoreInformationRoutes(
  service: StoreInformationService,
  accessControl: AccessControl,
) {
  return new Elysia({ prefix: "/store-information" })
    .use(accessControl)
    .onTransform(({ body }) => {
      if (!body || typeof body !== "object" || Array.isArray(body)) return;
      for (const [field, value] of Object.entries(body)) {
        if (typeof value === "string") {
          Object.assign(body, { [field]: value.trim() });
        }
      }
    })
    .get("/", () => service.get(), {
      detail: {
        summary: "Récupérer les informations du magasin",
        tags: ["Store information", "Admin"],
      },
      access: "store.manage",
    })
    .put("/", ({ body }) => service.update(body), {
      detail: {
        summary: "Mettre à jour les informations du magasin",
        description:
          "Les téléphones sont validés avec libphonenumber-js (France par défaut ou indicatif international) puis formatés. Les téléphones vides restent autorisés.",
        tags: ["Store information", "Admin"],
      },
      body: storeInformationBody,
      access: "store.manage",
    });
}
