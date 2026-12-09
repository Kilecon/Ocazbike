import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { clients } from "./clients";

const OPERATION_TYPES = sql`('repair', 'purchase', 'sale', 'rental')`;
const OPERATION_STATUSES = sql`('pending', 'in_progress', 'payment_pending', 'paid', 'cancelled')`;
const PAYMENT_METHODS = sql`('card', 'cheque', 'bank_transfer', 'cash', 'free')`;

/** A repair, sale, purchase or rental, and its billing lifecycle. */
export const operations = sqliteTable(
  "operations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    clientId: integer("client_id")
      .notNull()
      .references(() => clients.id),
    type: text("type").notNull(),
    // Read-only ISO projection; dateMs is the persisted source of truth.
    date: text("date").generatedAlwaysAs(
      sql`strftime('%Y-%m-%dT%H:%M:%SZ', date_ms / 1000, 'unixepoch')`,
      { mode: "virtual" },
    ),
    /** UTC milliseconds; always use it for filtering and sorting. */
    dateMs: integer("date_ms").notNull(),
    serviceStartAtMs: integer("service_start_at_ms"),
    serviceEndAtMs: integer("service_end_at_ms"),
    comment: text("comment"),
    status: text("status").notNull(),
  },
  (table) => [
    index("operations_date_ms_idx").on(table.dateMs),
    index("operations_client_type_date_ms_idx").on(
      table.clientId,
      table.type,
      table.dateMs,
      table.id,
    ),
    index("operations_status_type_idx").on(table.status, table.type),
    index("operations_type_date_ms_idx").on(table.type, table.dateMs, table.id),
    index("operations_status_date_ms_idx").on(
      table.status,
      table.dateMs,
      table.id,
    ),
    index("operations_type_status_date_ms_idx").on(
      table.type,
      table.status,
      table.dateMs,
      table.id,
    ),
    check("operations_type_check", sql`${table.type} IN ${OPERATION_TYPES}`),
    check(
      "operations_status_check",
      sql`${table.status} IN ${OPERATION_STATUSES}`,
    ),
  ],
);

/** The lines an operation bills, as entered and priced by the shop. */
export const operationLines = sqliteTable(
  "operation_lines",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    operationId: integer("operation_id")
      .notNull()
      .references(() => operations.id, { onDelete: "cascade" }),
    description: text("description").notNull(),
    quantity: text("quantity").notNull(),
    unitPrice: text("unit_price").notNull(),
    vatRate: text("vat_rate").notNull(),
    discount: text("discount").notNull().default("0"),
    total: text("total").notNull(),
  },
  (table) => [index("operation_lines_operation_id_idx").on(table.operationId)],
);

/** The quote of an operation; its encrypted content never changes. */
export const quotes = sqliteTable(
  "quotes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    operationId: integer("operation_id")
      .notNull()
      .references(() => operations.id, { onDelete: "cascade" }),
    encryptedPayload: text("encrypted_payload").notNull(),
    encryptionSalt: text("encryption_salt").notNull(),
    /** Plain copy of the number held in the encrypted payload. */
    documentNumber: text("document_number").notNull(),
    status: text("status", {
      enum: ["accepted", "pending", "rejected"],
    }).notNull(),
    issuedAtMs: integer("issued_at_ms").notNull(),
    statusChangedAtMs: integer("status_changed_at_ms").notNull(),
  },
  (table) => [
    uniqueIndex("quotes_operation_unique").on(table.operationId),
    uniqueIndex("quotes_document_number_unique").on(table.documentNumber),
    index("quotes_status_issued_idx").on(table.status, table.issuedAtMs),
    check(
      "quotes_status_check",
      sql`${table.status} IN ('accepted', 'pending', 'rejected')`,
    ),
    check(
      "quotes_dates_check",
      sql`${table.issuedAtMs} >= 0 AND ${table.statusChangedAtMs} >= ${table.issuedAtMs}`,
    ),
  ],
);

/** The invoice of an operation, and the only record of its payment. */
export const invoices = sqliteTable(
  "invoices",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    operationId: integer("operation_id")
      .notNull()
      .references(() => operations.id, { onDelete: "cascade" }),
    encryptedPayload: text("encrypted_payload").notNull(),
    encryptionSalt: text("encryption_salt").notNull(),
    /** Plain copy of the number held in the encrypted payload. */
    documentNumber: text("document_number").notNull(),
    status: text("status", { enum: ["paid", "unpaid"] }).notNull(),
    paymentMethod: text("payment_method", {
      enum: ["card", "cheque", "bank_transfer", "cash", "free"],
    }),
    paidAtMs: integer("paid_at_ms"),
    issuedAtMs: integer("issued_at_ms").notNull(),
  },
  (table) => [
    uniqueIndex("invoices_operation_unique").on(table.operationId),
    uniqueIndex("invoices_document_number_unique").on(table.documentNumber),
    index("invoices_status_issued_idx").on(table.status, table.issuedAtMs),
    check("invoices_status_check", sql`${table.status} IN ('paid', 'unpaid')`),
    check(
      "invoices_payment_method_check",
      sql`${table.paymentMethod} IS NULL OR ${table.paymentMethod} IN ${PAYMENT_METHODS}`,
    ),
    check(
      "invoices_payment_check",
      sql`(${table.status} = 'unpaid' AND ${table.paymentMethod} IS NULL AND ${table.paidAtMs} IS NULL) OR (${table.status} = 'paid' AND ${table.paymentMethod} IS NOT NULL AND ${table.paidAtMs} IS NOT NULL AND ${table.paidAtMs} >= ${table.issuedAtMs})`,
    ),
    check("invoices_issued_check", sql`${table.issuedAtMs} >= 0`),
  ],
);

/** Quotes and invoices emailed to clients: at most one per document and day. */
export const documentEmails = sqliteTable(
  "document_emails",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    operationId: integer("operation_id")
      .notNull()
      .references(() => operations.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["quote", "invoice"] }).notNull(),
    sentOnDay: text("sent_on_day").notNull(),
    /** Reservation date while sending, then delivery date. */
    sentAtMs: integer("sent_at_ms").notNull(),
    status: text("status", { enum: ["sending", "sent"] }).notNull(),
  },
  (table) => [
    uniqueIndex("document_emails_daily_unique").on(
      table.operationId,
      table.kind,
      table.sentOnDay,
    ),
    check(
      "document_emails_kind_check",
      sql`${table.kind} IN ('quote', 'invoice')`,
    ),
    check("document_emails_sent_check", sql`${table.sentAtMs} >= 0`),
    check(
      "document_emails_status_check",
      sql`${table.status} IN ('sending', 'sent')`,
    ),
  ],
);

/** Last number issued per document kind and calendar year (Europe/Paris). */
export const documentSequences = sqliteTable(
  "document_sequences",
  {
    kind: text("kind", { enum: ["quote", "invoice"] }).notNull(),
    year: integer("year").notNull(),
    lastNumber: integer("last_number").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.kind, table.year] }),
    check(
      "document_sequences_kind_check",
      sql`${table.kind} IN ('quote', 'invoice')`,
    ),
    check("document_sequences_number_check", sql`${table.lastNumber} > 0`),
  ],
);
