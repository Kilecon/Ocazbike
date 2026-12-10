/** What the shop does for the client in an operation. */
export const OPERATION_TYPES = [
  "repair",
  "purchase",
  "sale",
  "rental",
] as const;
export type OperationType = (typeof OPERATION_TYPES)[number];

/** Lifecycle of an operation, see `Operation`. */
export const OPERATION_STATUSES = [
  "pending",
  "in_progress",
  "payment_pending",
  "paid",
  "cancelled",
] as const;
export type OperationStatus = (typeof OPERATION_STATUSES)[number];

/** Statuses still requiring an action from the shop. */
export const ACTIVE_OPERATION_STATUSES = [
  "pending",
  "in_progress",
  "payment_pending",
] as const;
export type ActiveOperationStatus = (typeof ACTIVE_OPERATION_STATUSES)[number];

/** "free" settles an invoice whose total is zero. */
export const PAYMENT_METHODS = [
  "card",
  "cheque",
  "bank_transfer",
  "cash",
  "free",
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type QuoteStatus = "pending" | "accepted" | "rejected";
export type InvoiceStatus = "unpaid" | "paid";
export type DocumentKind = "quote" | "invoice";
