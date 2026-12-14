/**
 * Ports of the billing feature: what its use cases need from the outside,
 * implemented by adapters (infrastructure, other features) wired in app.ts.
 */
import type { DocumentIssuer } from "@ocazbike/billing-documents";
import type {
  DocumentClient,
  DocumentContent,
  DocumentSubject,
} from "../domain/documents";
import type { OpeningPlan, OperationState } from "../domain/Operation";
import type { PricedLine } from "../domain/operationLines";
import type {
  DocumentKind,
  OperationStatus,
  OperationType,
} from "../domain/vocabulary";
import type {
  DocumentSnapshot,
  OperationCounts,
  OperationPage,
  OperationRecord,
} from "./views";

export interface OperationFilters {
  clientId?: number;
  type?: OperationType;
  statuses?: OperationStatus[];
  search?: string;
  page: number;
  limit: number;
}

/** An operation to store, as planned by the workflow. Dates are UTC milliseconds. */
export interface NewOperation {
  clientId: number;
  type: OperationType;
  date: number;
  serviceStartAt: number | null;
  serviceEndAt: number | null;
  comment: string | null;
  status: OpeningPlan["status"];
  lines: PricedLine[];
}

/** An operation loaded for a decision, with the content of its quote if any. */
export interface StoredOperation {
  state: OperationState;
  quote: DocumentContent | null;
}

/**
 * Storage available within one atomic transaction. It only reads and writes:
 * every decision is taken by the workflow. Calls are synchronous because the
 * SQLite driver runs transactions synchronously.
 */
export interface OperationTransaction {
  clientExists(clientId: number): boolean;
  insertOperation(operation: NewOperation): number;
  load(id: number): StoredOperation | null;
  /** The operation and its client as they stand, to be printed on a document. */
  subject(id: number): DocumentSubject;
  /** Reserves the next number of a kind and year; released on rollback. */
  nextSequence(kind: DocumentKind, year: number): number;
  insertDocument(
    operationId: number,
    content: DocumentContent,
    issuedAt: number,
    quoteStatus?: NonNullable<OpeningPlan["quote"]>,
  ): void;
  /** Persists what changed between two states; issued documents must exist. */
  save(before: Readonly<OperationState>, after: Readonly<OperationState>): void;
}

export interface OperationRepository {
  countOperations(): Promise<OperationCounts>;
  listOperations(filters: OperationFilters): Promise<OperationPage>;
  getOperation(id: number): Promise<OperationRecord | null>;
  /** Runs `work` atomically: nothing is kept if it throws. */
  transaction<T>(work: (operations: OperationTransaction) => T): T;
}

/**
 * Client data billing reads, provided by the clients feature. Lookups are
 * synchronous so they can run within a billing transaction. Client data is
 * encrypted: `findMatchingClients` narrows candidates through a blind index
 * of trigrams, then decrypts them; it rejects searches without any word of
 * at least 3 characters, which the index cannot narrow.
 */
export interface ClientDirectory {
  getContact(id: number): DocumentClient | null;
  getIdentities(
    ids: readonly number[],
  ): Map<number, Pick<DocumentClient, "firstname" | "lastname" | "email">>;
  findMatchingClients(search: string): Promise<{ id: number }[]>;
}

export type DocumentEmailSentAt = Partial<Record<DocumentKind, number>>;

/** A reservation left by an interrupted delivery can be taken over after this. */
export const EMAIL_RESERVATION_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * Records billing emails: at most one per document, kind and day. An email is
 * reserved before its delivery, then confirmed or released.
 */
export interface DocumentEmailLog {
  /**
   * Returns false when that day's email was delivered, or is being delivered
   * under a reservation younger than `EMAIL_RESERVATION_TIMEOUT_MS`.
   */
  reserve(
    operationId: number,
    kind: DocumentKind,
    day: string,
    sentAtMs: number,
  ): Promise<boolean>;
  confirm(operationId: number, kind: DocumentKind, day: string): Promise<void>;
  release(operationId: number, kind: DocumentKind, day: string): Promise<void>;
  /** Date of the last delivered email per document and kind. */
  lastSentAt(operationIds: number[]): Promise<Map<number, DocumentEmailSentAt>>;
}

/** The shop as printed on documents, provided by the store-information feature. */
export interface DocumentIssuerSource {
  get(): Promise<DocumentIssuer>;
}

/** Sends a quote or an invoice of an operation to its client. */
export interface BillingDocumentSender {
  send(
    operation: OperationRecord,
    kind: DocumentKind,
  ): Promise<BillingEmailResult>;
}

export interface BillingEmailResult {
  kind: DocumentKind;
  sentAt: number;
}

export type EmailStatusReader = Pick<DocumentEmailLog, "lastSentAt">;

/** Renders the HTML of a document as a PDF. */
export interface HtmlToPdfRenderer {
  render(html: string): Promise<Uint8Array>;
}

export interface BillingEmailMessage {
  subject: string;
  text: string;
  html: string;
  filename: string;
}

/** Formats a document for its client: the email carrying it and its PDF. */
export interface BillingDocumentFormatter {
  composeEmail(
    operation: OperationRecord,
    snapshot: DocumentSnapshot,
    issuer: DocumentIssuer,
  ): BillingEmailMessage;
  renderPdf(
    snapshot: DocumentSnapshot,
    issuer: DocumentIssuer,
  ): Promise<Uint8Array>;
}
