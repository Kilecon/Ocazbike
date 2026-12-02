import { formatCents, lineTotalCents, parseCents } from "./pricing";
import type {
  DocumentIssuer,
  DocumentTemplateData,
  IssuedDocument,
} from "./types";

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid billing document data");
  }
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  if (typeof value !== "string")
    throw new Error("Invalid billing document text");
  return value;
}

function nullableText(value: unknown): string | null {
  return value === null || value === undefined ? null : text(value);
}

function cents(value: bigint | null): bigint {
  if (value === null) throw new Error("Invalid billing document amount");
  return value;
}

export function documentDataFromSnapshot(
  snapshot: IssuedDocument,
  storeInformation: DocumentIssuer,
): DocumentTemplateData {
  const { payload } = snapshot;
  const operationType = payload.type;
  if (
    operationType !== undefined &&
    operationType !== "repair" &&
    operationType !== "purchase" &&
    operationType !== "sale" &&
    operationType !== "rental"
  ) {
    throw new Error("Invalid billing document operation type");
  }
  const client = record(payload.client);
  if (
    typeof client.isProfessional !== "boolean" ||
    !Array.isArray(payload.lines)
  ) {
    throw new TypeError("Invalid billing document client or lines");
  }
  // Exact cents: the VAT of a line is its issued total minus quantity × unit
  // price excluding VAT, so the subtotal and the VAT always add up to the total.
  let subtotalCents = 0n;
  let totalCents = 0n;
  const lines = payload.lines.map((value: unknown) => {
    const line = record(value);
    const quantity = text(line.quantity);
    const unitPrice = text(line.unitPrice);
    const vatRate = text(line.vatRate);
    const total = cents(parseCents(text(line.total)));
    if (Number(quantity) <= 0 || Number(vatRate) > 100) {
      throw new Error("Invalid billing document quantity or VAT");
    }
    subtotalCents += cents(
      lineTotalCents({ quantity, unitPrice, vatRate: "0" }),
    );
    totalCents += total;
    return {
      description: text(line.description),
      quantity: Number(quantity),
      unitPriceExcludingTax: Number(unitPrice),
      unitPriceIncludingTax: formatCents(
        cents(lineTotalCents({ quantity: "1", unitPrice, vatRate })),
      ),
      total: formatCents(total),
    };
  });
  const date = payload.date;
  if (
    (typeof date !== "number" && typeof date !== "string") ||
    !Number.isFinite(new Date(date).getTime())
  ) {
    throw new TypeError("Invalid billing document date");
  }
  const validUntil = payload.validUntil;
  if (
    validUntil !== undefined &&
    validUntil !== null &&
    ((typeof validUntil !== "number" && typeof validUntil !== "string") ||
      !Number.isFinite(new Date(validUntil).getTime()))
  ) {
    throw new Error("Invalid billing document validity date");
  }
  return {
    storeInformation,
    client: {
      firstname: text(client.firstname),
      lastname: text(client.lastname),
      email: text(client.email),
      phonenumber: text(client.phonenumber),
      address: nullableText(client.address),
      addressComplement: nullableText(client.addressComplement),
      isProfessional: client.isProfessional,
      companyName: nullableText(client.companyName),
      siret: nullableText(client.siret),
      vatNumber: nullableText(client.vatNumber),
    },
    billingDocument: {
      operationType,
      number: text(payload.documentNumber),
      date,
      validUntil,
      settledDate: snapshot.paidAt,
      lines,
      subtotal: formatCents(subtotalCents),
      taxTotal: formatCents(totalCents - subtotalCents),
      total: formatCents(totalCents),
      status: snapshot.status,
      paymentMethod: snapshot.paymentMethod,
      legalNotices: nullableText(payload.comment) ?? undefined,
    },
  };
}
