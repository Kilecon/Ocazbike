import { Money } from "../../../kernel/Money";
import type { PricedLine } from "./operationLines";
import type { DocumentKind, OperationType } from "./vocabulary";

export const QUOTE_VALIDITY_MS = 30 * 24 * 60 * 60 * 1000;

/** Client identity printed on quotes and invoices. */
export interface DocumentClient {
  id: number;
  firstname: string;
  lastname: string;
  email: string;
  phonenumber: string;
  address: string | null;
  addressComplement: string | null;
  isProfessional: boolean;
  companyName: string | null;
  siret: string | null;
}

/** A line as printed on an issued document, see `PricedLine`. */
export interface DocumentLine {
  /** Total including VAT. */
  total: string;
  [field: string]: unknown;
}

/**
 * Immutable content of an issued quote or invoice. Documents issued by older
 * releases may lack some fields, hence the open shape beyond these.
 */
export interface DocumentContent {
  documentNumber: string;
  documentKind: DocumentKind;
  lines: DocumentLine[];
  [field: string]: unknown;
}

/** What the document is about, as it stands when the document is issued. */
export interface DocumentSubject {
  operationId: number;
  type: OperationType | string;
  date: number;
  serviceStartAt: number | null;
  serviceEndAt: number | null;
  comment: string | null;
  client: DocumentClient;
  lines: PricedLine[];
}

/**
 * Numbers follow each other without gaps within a kind and a year, such as
 * FAC202600042 for the 42nd invoice of 2026.
 */
export function documentNumber(
  kind: DocumentKind,
  year: number,
  sequence: number,
): string {
  const prefix = kind === "quote" ? "DEV" : "FAC";
  return `${prefix}${year}${String(sequence).padStart(5, "0")}`;
}

/** A quote, or an invoice for an operation that had no quote. */
export function draftDocument(
  kind: DocumentKind,
  number: string,
  subject: DocumentSubject,
  issuedAt: number,
): DocumentContent {
  return {
    documentNumber: number,
    documentKind: kind,
    operationId: subject.operationId,
    type: subject.type,
    date: kind === "invoice" ? issuedAt : subject.date,
    ...(kind === "quote" ? { validUntil: issuedAt + QUOTE_VALIDITY_MS } : {}),
    serviceStartAt: subject.serviceStartAt,
    serviceEndAt: subject.serviceEndAt,
    comment: subject.comment,
    client: subject.client,
    lines: subject.lines,
  };
}

/** The invoice bills exactly what the client accepted in the quote. */
export function invoiceFromAcceptedQuote(
  quote: DocumentContent,
  number: string,
  issuedAt: number,
): DocumentContent {
  const {
    status: _status,
    paymentStatus: _paymentStatus,
    paymentMethod: _paymentMethod,
    paidAt: _paidAt,
    validUntil: _validUntil,
    ...quoteContent
  } = quote;
  return {
    ...quoteContent,
    documentNumber: number,
    sourceDocumentNumber: quote.documentNumber,
    documentKind: "invoice",
    date: issuedAt,
  };
}

/** Invoices bill the accepted quote when there is one, else the current lines. */
export function invoiceDocument(
  number: string,
  issuedAt: number,
  acceptedQuote: DocumentContent | null,
  subject: () => DocumentSubject,
): DocumentContent {
  return acceptedQuote
    ? invoiceFromAcceptedQuote(acceptedQuote, number, issuedAt)
    : draftDocument("invoice", number, subject(), issuedAt);
}

export function documentTotal(content: Pick<DocumentContent, "lines">): Money {
  return Money.sum(content.lines.map(({ total }) => Money.parse(total)));
}
