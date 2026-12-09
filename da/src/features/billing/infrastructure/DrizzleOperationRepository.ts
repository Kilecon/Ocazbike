import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { Money } from "../../../kernel/Money";
import type { DataProtector } from "../../../shared/crypto/DataProtector";
import type {
  AppDatabase,
  DatabaseExecutor,
} from "../../../shared/database/db";
import {
  documentSequences,
  invoices,
  operationLines,
  operations,
  quotes,
} from "../../../shared/database/schema/operations";
import { storedValue } from "../../../shared/database/storedValues";
import type {
  ClientDirectory,
  NewOperation,
  OperationFilters,
  OperationRepository,
  OperationTransaction,
  StoredOperation,
} from "../application/ports";
import {
  emptyOperationCounts,
  type OperationListItem,
  type OperationRecord,
  toOperationListItem,
} from "../application/views";
import {
  type DocumentClient,
  type DocumentContent,
  type DocumentSubject,
  documentTotal,
} from "../domain/documents";
import type { OperationState } from "../domain/Operation";
import {
  ACTIVE_OPERATION_STATUSES,
  type DocumentKind,
  OPERATION_STATUSES,
  OPERATION_TYPES,
} from "../domain/vocabulary";
import { parseDocumentContent } from "./storedDocumentContent";

type BillingTransaction = Parameters<
  Parameters<AppDatabase["transaction"]>[0]
>[0];

/**
 * Client lookups bound to a database executor, so that lookups made during a
 * billing transaction read within that transaction.
 */
export interface TransactionalClientDirectory extends ClientDirectory {
  within(executor: DatabaseExecutor): ClientDirectory;
}

type DocumentRow = typeof operations.$inferSelect;

function operationColumns(row: Pick<DocumentRow, "type" | "status">) {
  return {
    type: storedValue(OPERATION_TYPES, row.type, "operation type"),
    status: storedValue(OPERATION_STATUSES, row.status, "operation status"),
  };
}

type EncryptedBillingRow = {
  encryptedPayload: string;
  encryptionSalt: string;
};

function quoteForOperation(executor: DatabaseExecutor, id: number) {
  return executor.select().from(quotes).where(eq(quotes.operationId, id)).get();
}

function invoiceForOperation(executor: DatabaseExecutor, id: number) {
  return executor
    .select()
    .from(invoices)
    .where(eq(invoices.operationId, id))
    .get();
}

export class DrizzleOperationRepository implements OperationRepository {
  constructor(
    private readonly database: AppDatabase,
    private readonly protector: DataProtector,
    private readonly clients: TransactionalClientDirectory,
  ) {}

  transaction<T>(work: (operations: OperationTransaction) => T): T {
    return this.database.transaction((transaction) => {
      const clients = this.clients.within(transaction);
      return work({
        clientExists: (clientId) => clients.getContact(clientId) !== null,
        insertOperation: (operation) =>
          this.insertOperation(transaction, operation),
        load: (id) => this.loadOperation(transaction, id),
        subject: (id) => this.loadSubject(transaction, clients, id),
        nextSequence: (kind, year) =>
          this.nextSequence(transaction, kind, year),
        insertDocument: (operationId, content, issuedAt, quoteStatus) =>
          this.insertDocument(
            transaction,
            operationId,
            content,
            issuedAt,
            quoteStatus,
          ),
        save: (before, after) => this.saveOperation(transaction, before, after),
      });
    });
  }

  async countOperations() {
    const counts = emptyOperationCounts();
    const rows = await this.database
      .select({
        type: operations.type,
        status: operations.status,
        total: count(),
      })
      .from(operations)
      .where(inArray(operations.status, [...ACTIVE_OPERATION_STATUSES]))
      .groupBy(operations.status, operations.type);
    for (const row of rows) {
      const type = OPERATION_TYPES.find((value) => value === row.type);
      const status = ACTIVE_OPERATION_STATUSES.find(
        (value) => value === row.status,
      );
      if (!type || !status) throw new Error("Invalid operation count group");
      counts[type][status] = row.total;
    }
    return counts;
  }

  async listOperations(input: OperationFilters) {
    const matchingClients = input.search
      ? await this.clients.findMatchingClients(input.search)
      : null;
    const filters = [
      input.clientId ? eq(operations.clientId, input.clientId) : undefined,
      input.type ? eq(operations.type, input.type) : undefined,
      input.statuses?.length
        ? inArray(operations.status, input.statuses)
        : undefined,
      matchingClients
        ? inArray(
            operations.clientId,
            matchingClients.map(({ id }) => id),
          )
        : undefined,
    ].filter((filter) => filter !== undefined);
    const where = filters.length ? and(...filters) : undefined;
    const [totalRow] = await this.database
      .select({ total: count() })
      .from(operations)
      .where(where);
    const rows = await this.database
      .select({
        operation: {
          id: operations.id,
          clientId: operations.clientId,
          type: operations.type,
          date: operations.dateMs,
          serviceStartAt: operations.serviceStartAtMs,
          serviceEndAt: operations.serviceEndAtMs,
          comment: operations.comment,
          status: operations.status,
        },
        quote: {
          status: quotes.status,
          createdAt: quotes.issuedAtMs,
          updatedAt: quotes.statusChangedAtMs,
        },
        invoice: {
          status: invoices.status,
          createdAt: invoices.issuedAtMs,
          paymentMethod: invoices.paymentMethod,
          paidAt: invoices.paidAtMs,
        },
      })
      .from(operations)
      .leftJoin(quotes, eq(quotes.operationId, operations.id))
      .leftJoin(invoices, eq(invoices.operationId, operations.id))
      .where(where)
      .orderBy(desc(operations.dateMs), desc(operations.id))
      .limit(input.limit)
      .offset((input.page - 1) * input.limit);
    const operationIds = rows.map(({ operation }) => operation.id);
    const lineRows = operationIds.length
      ? await this.database
          .select({
            operationId: operationLines.operationId,
            description: operationLines.description,
            quantity: operationLines.quantity,
          })
          .from(operationLines)
          .where(inArray(operationLines.operationId, operationIds))
          .orderBy(asc(operationLines.id))
      : [];
    const linesById = new Map<number, OperationListItem["lines"]>();
    for (const { operationId, ...line } of lineRows) {
      const lines = linesById.get(operationId) ?? [];
      lines.push(line);
      linesById.set(operationId, lines);
    }
    const identities = this.clients.getIdentities([
      ...new Set(rows.map(({ operation }) => operation.clientId)),
    ]);
    const items = rows.map(({ operation, quote, invoice }) => {
      const client = identities.get(operation.clientId);
      if (!client) {
        throw new Error(`Client ${operation.clientId} of an operation is gone`);
      }
      const snapshots: OperationListItem["snapshots"] = [];
      if (quote) snapshots.push({ kind: "quote", ...quote });
      if (invoice)
        snapshots.push({
          kind: "invoice",
          ...invoice,
          updatedAt: invoice.paidAt ?? invoice.createdAt,
        });
      return toOperationListItem({
        ...operation,
        ...operationColumns(operation),
        paymentMethod: invoice?.paymentMethod ?? null,
        paidAt: invoice?.paidAt ?? null,
        client,
        lines: linesById.get(operation.id) ?? [],
        snapshots,
      });
    });
    return {
      operations: items,
      page: input.page,
      limit: input.limit,
      total: totalRow.total,
    };
  }

  /** Reads synchronously, so the operation and its documents are consistent. */
  async getOperation(id: number): Promise<OperationRecord | null> {
    const row = this.database
      .select()
      .from(operations)
      .where(eq(operations.id, id))
      .get();
    if (!row) return null;

    const lines = this.database
      .select()
      .from(operationLines)
      .where(eq(operationLines.operationId, id))
      .orderBy(asc(operationLines.id))
      .all();
    const quote = quoteForOperation(this.database, id);
    const invoice = invoiceForOperation(this.database, id);
    const snapshots: OperationRecord["snapshots"] = [];
    if (quote) {
      snapshots.push({
        kind: "quote",
        status: quote.status,
        payload: this.decryptSnapshotPayload(quote),
        createdAt: quote.issuedAtMs,
        updatedAt: quote.statusChangedAtMs,
      });
    }
    if (invoice) {
      snapshots.push({
        kind: "invoice",
        status: invoice.status,
        payload: this.decryptSnapshotPayload(invoice),
        createdAt: invoice.issuedAtMs,
        updatedAt: invoice.paidAtMs ?? invoice.issuedAtMs,
        paymentMethod: invoice.paymentMethod,
        paidAt: invoice.paidAtMs,
      });
    }

    return {
      id: row.id,
      clientId: row.clientId,
      ...operationColumns(row),
      date: row.dateMs,
      serviceStartAt: row.serviceStartAtMs,
      serviceEndAt: row.serviceEndAtMs,
      comment: row.comment,
      paymentMethod: invoice?.paymentMethod ?? null,
      paidAt: invoice?.paidAtMs ?? null,
      lines,
      client: contact(this.clients, row.clientId),
      snapshots,
    };
  }

  private insertOperation(
    transaction: BillingTransaction,
    operation: NewOperation,
  ): number {
    const [document] = transaction
      .insert(operations)
      .values({
        clientId: operation.clientId,
        type: operation.type,
        dateMs: operation.date,
        serviceStartAtMs: operation.serviceStartAt,
        serviceEndAtMs: operation.serviceEndAt,
        comment: operation.comment,
        status: operation.status,
      })
      .returning({ id: operations.id })
      .all();

    if (operation.lines.length) {
      transaction
        .insert(operationLines)
        .values(
          operation.lines.map((line) => ({
            operationId: document.id,
            description: line.description,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            vatRate: line.vatRate,
            discount: line.discount,
            total: line.total,
          })),
        )
        .run();
    }
    return document.id;
  }

  private loadOperation(
    transaction: BillingTransaction,
    id: number,
  ): StoredOperation | null {
    const [document] = transaction
      .select()
      .from(operations)
      .where(eq(operations.id, id))
      .limit(1)
      .all();
    if (!document) return null;
    const lineTotals = transaction
      .select({ total: operationLines.total })
      .from(operationLines)
      .where(eq(operationLines.operationId, id))
      .all();
    const quoteRow = quoteForOperation(transaction, id);
    const invoiceRow = invoiceForOperation(transaction, id);
    const quote = quoteRow ? this.decryptSnapshotPayload(quoteRow) : null;
    return {
      quote,
      state: {
        id,
        status: operationColumns(document).status,
        linesTotal: Money.sum(
          lineTotals.map(({ total }) => Money.parse(total)),
        ),
        quote:
          quoteRow && quote
            ? {
                status: quoteRow.status,
                statusChangedAt: quoteRow.statusChangedAtMs,
                total: documentTotal(quote),
              }
            : null,
        invoice: invoiceRow
          ? {
              status: invoiceRow.status,
              issuedAt: invoiceRow.issuedAtMs,
              total: documentTotal(this.decryptSnapshotPayload(invoiceRow)),
              paymentMethod: invoiceRow.paymentMethod,
              paidAt: invoiceRow.paidAtMs,
            }
          : null,
      },
    };
  }

  private saveOperation(
    transaction: BillingTransaction,
    before: Readonly<OperationState>,
    after: Readonly<OperationState>,
  ) {
    const { id } = after;
    if (after.quote && after.quote.status !== before.quote?.status) {
      transaction
        .update(quotes)
        .set({
          status: after.quote.status,
          statusChangedAtMs: after.quote.statusChangedAt,
        })
        .where(eq(quotes.operationId, id))
        .run();
    }

    if (after.invoice && !invoiceForOperation(transaction, id)) {
      throw new Error(
        `Invoice of operation ${id} must be issued before saving`,
      );
    }
    if (after.invoice?.status === "paid" && before.invoice?.status !== "paid") {
      const { paymentMethod, paidAt } = after.invoice;
      if (!paymentMethod || paidAt === null) {
        throw new Error(`Invoice ${id} was settled without a payment`);
      }
      transaction
        .update(invoices)
        .set({ status: "paid", paymentMethod, paidAtMs: paidAt })
        .where(eq(invoices.operationId, id))
        .run();
    }

    transaction
      .update(operations)
      .set({ status: after.status })
      .where(eq(operations.id, id))
      .run();
  }

  private loadSubject(
    transaction: BillingTransaction,
    clients: ClientDirectory,
    id: number,
  ): DocumentSubject {
    const [row] = transaction
      .select({
        type: operations.type,
        dateMs: operations.dateMs,
        serviceStartAtMs: operations.serviceStartAtMs,
        serviceEndAtMs: operations.serviceEndAtMs,
        comment: operations.comment,
        clientId: operations.clientId,
      })
      .from(operations)
      .where(eq(operations.id, id))
      .limit(1)
      .all();
    if (!row) throw new Error(`Operation ${id} disappeared`);

    const lines = transaction
      .select({
        description: operationLines.description,
        quantity: operationLines.quantity,
        unitPrice: operationLines.unitPrice,
        vatRate: operationLines.vatRate,
        discount: operationLines.discount,
        total: operationLines.total,
      })
      .from(operationLines)
      .where(eq(operationLines.operationId, id))
      .orderBy(asc(operationLines.id))
      .all();
    return {
      operationId: id,
      type: operationColumns({ ...row, status: "pending" }).type,
      date: row.dateMs,
      serviceStartAt: row.serviceStartAtMs,
      serviceEndAt: row.serviceEndAtMs,
      comment: row.comment,
      client: contact(clients, row.clientId),
      lines,
    };
  }

  private nextSequence(
    transaction: BillingTransaction,
    kind: DocumentKind,
    year: number,
  ): number {
    const { lastNumber } = transaction
      .insert(documentSequences)
      .values({ kind, year, lastNumber: 1 })
      .onConflictDoUpdate({
        target: [documentSequences.kind, documentSequences.year],
        set: { lastNumber: sql`${documentSequences.lastNumber} + 1` },
      })
      .returning({ lastNumber: documentSequences.lastNumber })
      .get();
    return lastNumber;
  }

  /** Stores an issued document; its encrypted content never changes afterwards. */
  private insertDocument(
    transaction: BillingTransaction,
    id: number,
    content: DocumentContent,
    issuedAt: number,
    quoteStatus: "pending" | "accepted" = "pending",
  ) {
    const salt = this.protector.createSalt();
    const row = {
      operationId: id,
      encryptedPayload: this.protector
        .createFieldProtector(salt)
        .encrypt(JSON.stringify(content)),
      encryptionSalt: salt.toString("base64url"),
      documentNumber: content.documentNumber,
      issuedAtMs: issuedAt,
    };
    if (content.documentKind === "quote") {
      transaction
        .insert(quotes)
        .values({ ...row, status: quoteStatus, statusChangedAtMs: issuedAt })
        .run();
    } else {
      transaction
        .insert(invoices)
        .values({ ...row, status: "unpaid" })
        .run();
    }
  }

  private decryptSnapshotPayload(
    snapshot: EncryptedBillingRow,
  ): DocumentContent {
    const plaintext = this.protector
      .createFieldProtector(Buffer.from(snapshot.encryptionSalt, "base64url"))
      .decrypt(snapshot.encryptedPayload);
    if (plaintext === null) {
      throw new Error("Billing snapshot payload is unexpectedly empty");
    }
    return parseDocumentContent(plaintext);
  }
}

function contact(clients: ClientDirectory, clientId: number): DocumentClient {
  const client = clients.getContact(clientId);
  if (!client) throw new Error(`Client ${clientId} of an operation is gone`);
  return client;
}
