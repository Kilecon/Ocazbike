/** The shop, as printed on its quotes and invoices. */
export interface DocumentIssuer {
  name: string;
  address: string;
  phone: string;
  secondaryPhone: string;
  email: string;
  siret: string;
  apeCode: string;
  vatNumber: string;
  bankName: string;
  iban: string;
  bic: string;
}

export type DocumentPaymentMethod =
  | "card"
  | "cheque"
  | "bank_transfer"
  | "cash"
  | "free";

/** An issued quote or invoice, as returned by the API. */
export interface IssuedDocument {
  kind: "quote" | "invoice";
  status: string;
  /** Immutable content captured when the document was issued. */
  payload: Record<string, unknown>;
  paymentMethod?: DocumentPaymentMethod | null;
  paidAt?: number | null;
}

export type DocumentTemplateType = "invoice" | "quote";
export type DocumentTemplateAudience = "client" | "pro";

export interface DocumentTemplateClient {
  firstname: string;
  lastname: string;
  email: string;
  phonenumber: string;
  address: string | null;
  addressComplement: string | null;
  isProfessional: boolean;
  companyName: string | null;
  siret: string | null;
  vatNumber: string | null;
}

export interface DocumentTemplateLine {
  description: string;
  quantity: number | string;
  unitPriceExcludingTax: number | string;
  unitPriceIncludingTax: number | string;
  total: number | string;
}

export interface DocumentTemplateBillingDocument {
  operationType?: "repair" | "purchase" | "sale" | "rental";
  number: string;
  date: string | number;
  settledDate?: string | number | null;
  validUntil?: string | number | null;
  lines: readonly DocumentTemplateLine[];
  subtotal: number | string;
  taxTotal: number | string;
  total: number | string;
  legalNotices?: string;
  status?: string;
  paymentMethod?: DocumentPaymentMethod | null;
}

export interface DocumentTemplateData {
  storeInformation: DocumentIssuer;
  client: DocumentTemplateClient;
  billingDocument: DocumentTemplateBillingDocument;
}

export type DocumentTemplatePreviewData = Omit<
  DocumentTemplateData,
  "storeInformation"
>;
