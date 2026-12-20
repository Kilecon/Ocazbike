import type { DocumentClient, DocumentContent } from "../domain/documents";
import { OperationNotFoundError } from "../domain/errors";
import type {
  ACTIVE_OPERATION_STATUSES,
  DocumentKind,
  InvoiceStatus,
  OperationStatus,
  OperationType,
  PaymentMethod,
  QuoteStatus,
} from "../domain/vocabulary";

export type OperationCounts = Record<
  OperationType,
  Record<(typeof ACTIVE_OPERATION_STATUSES)[number], number>
>;

export function emptyOperationCounts(): OperationCounts {
  return {
    repair: { pending: 0, in_progress: 0, payment_pending: 0 },
    sale: { pending: 0, in_progress: 0, payment_pending: 0 },
    purchase: { pending: 0, in_progress: 0, payment_pending: 0 },
    rental: { pending: 0, in_progress: 0, payment_pending: 0 },
  };
}

export interface OperationLineRecord {
  id: number;
  operationId: number;
  description: string;
  quantity: string;
  unitPrice: string;
  vatRate: string;
  discount: string;
  total: string;
}

/** An operation as stored. All timestamps are UTC milliseconds. */
export interface OperationData {
  id: number;
  clientId: number;
  type: OperationType;
  date: number;
  comment: string | null;
  status: OperationStatus;
  serviceStartAt: number | null;
  serviceEndAt: number | null;
  /** Payment of the invoice, once paid. */
  paymentMethod: PaymentMethod | null;
  paidAt: number | null;
  lines: OperationLineRecord[];
}

export interface DocumentSnapshot {
  kind: DocumentKind;
  status: QuoteStatus | InvoiceStatus;
  payload: DocumentContent;
  createdAt: number;
  updatedAt: number;
  paymentMethod?: PaymentMethod | null;
  paidAt?: number | null;
}

export interface OperationRecord extends OperationData {
  client: DocumentClient;
  snapshots: DocumentSnapshot[];
}

export interface OperationPage {
  operations: OperationListItem[];
  page: number;
  limit: number;
  total: number;
}

export interface OperationListItem
  extends Omit<OperationRecord, "client" | "snapshots" | "lines"> {
  closedAt: number | null;
  client: Pick<OperationRecord["client"], "firstname" | "lastname" | "email">;
  lines: Pick<OperationLineRecord, "description" | "quantity">[];
  snapshots: Omit<DocumentSnapshot, "payload">[];
}

export function toOperationListItem(
  operation: Omit<OperationRecord, "lines" | "snapshots" | "client"> & {
    lines: Pick<OperationLineRecord, "description" | "quantity">[];
    client: OperationListItem["client"];
    snapshots: (Omit<DocumentSnapshot, "payload"> & {
      payload?: DocumentContent;
    })[];
  },
): OperationListItem {
  const invoice = operation.snapshots.find(({ kind }) => kind === "invoice");
  const rejectedQuote = operation.snapshots.find(
    ({ kind, status }) => kind === "quote" && status === "rejected",
  );
  const { lines, ...summary } = operation;
  const invoicePaidAt =
    invoice?.status === "paid" ? (invoice.paidAt ?? null) : null;
  const closedAt = rejectedQuote ? rejectedQuote.updatedAt : invoicePaidAt;
  return {
    ...summary,
    closedAt,
    serviceStartAt: operation.serviceStartAt ?? operation.date,
    serviceEndAt: operation.serviceEndAt ?? closedAt,
    client: {
      firstname: operation.client.firstname,
      lastname: operation.client.lastname,
      email: operation.client.email,
    },
    lines: lines.map(({ description, quantity }) => ({
      description,
      quantity,
    })),
    snapshots: operation.snapshots.map(
      ({ payload: _payload, ...metadata }) => metadata,
    ),
  };
}

export function found(operation: OperationRecord | null): OperationRecord {
  if (!operation) throw new OperationNotFoundError();
  return operation;
}
