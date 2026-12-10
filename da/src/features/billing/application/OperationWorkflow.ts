import { iso8601ToUtcTimestamp } from "../../../kernel/iso8601";
import { shopYear } from "../../../kernel/shopCalendar";
import {
  documentNumber,
  draftDocument,
  invoiceDocument,
} from "../domain/documents";
import {
  BillingEmailError,
  ClientNotFoundError,
  OperationNotFoundError,
} from "../domain/errors";
import { Operation } from "../domain/Operation";
import type { BillingLine } from "../domain/operationLines";
import type {
  DocumentKind,
  OperationType,
  PaymentMethod,
} from "../domain/vocabulary";
import { withEmailStatus } from "./emailStatus";
import type {
  BillingDocumentSender,
  BillingEmailResult,
  EmailStatusReader,
  OperationRepository,
  OperationTransaction,
} from "./ports";
import { found, type OperationRecord } from "./views";

/** Dates are ISO 8601 strings with a mandatory timezone (`Z` or `±HH:mm`). */
export interface OpenOperationCommand {
  clientId: number;
  type: OperationType;
  date: string;
  comment?: string;
  serviceStartAt?: string;
  serviceEndAt?: string;
  lines?: BillingLine[];
  createQuote?: boolean;
  sendQuoteEmail?: boolean;
}

/** Outcome of an email sent alongside a step; a failure never undoes the step. */
export type EmailOutcome =
  | { status: "sent"; kind: DocumentKind; sentAt: number }
  | { status: "failed"; kind: DocumentKind; code: string; message: string };

/** What the shop does with an operation, from opening it to its payment. */
export class OperationWorkflow {
  constructor(
    private readonly operations: OperationRepository,
    private readonly documents: BillingDocumentSender,
    private readonly emails: EmailStatusReader,
    private readonly now: () => number = Date.now,
  ) {}

  async open(command: OpenOperationCommand) {
    const plan = Operation.plan(command);
    const id = this.operations.transaction((transaction) => {
      if (!transaction.clientExists(command.clientId)) return null;
      const id = transaction.insertOperation({
        clientId: command.clientId,
        type: command.type,
        date: iso8601ToUtcTimestamp(command.date),
        serviceStartAt: optionalTimestamp(command.serviceStartAt),
        serviceEndAt: optionalTimestamp(command.serviceEndAt),
        comment: command.comment ?? null,
        status: plan.status,
        lines: plan.lines,
      });
      if (plan.quote) {
        const issuedAt = this.now();
        const content = draftDocument(
          "quote",
          this.nextNumber(transaction, "quote", issuedAt),
          transaction.subject(id),
          issuedAt,
        );
        transaction.insertDocument(id, content, issuedAt, plan.quote);
      }
      return id;
    });
    if (id === null) throw new ClientNotFoundError();
    const operation = await this.load(id);
    const hasQuote = operation.snapshots.some(({ kind }) => kind === "quote");
    return this.present(
      operation,
      command.sendQuoteEmail && hasQuote
        ? await this.tryEmail(operation, "quote")
        : undefined,
    );
  }

  async acceptQuote(id: number) {
    return this.present(
      await this.apply(id, (operation, now) => operation.acceptQuote(now)),
    );
  }

  async rejectQuote(id: number) {
    return this.present(
      await this.apply(id, (operation, now) => operation.rejectQuote(now)),
    );
  }

  async complete(id: number) {
    return this.present(
      await this.apply(id, (operation, now) => operation.complete(now)),
    );
  }

  async recordPayment(
    id: number,
    method: PaymentMethod,
    options: { sendInvoiceEmail?: boolean } = {},
  ) {
    const operation = await this.apply(id, (current, now) =>
      current.recordPayment(method, now),
    );
    return this.present(
      operation,
      options.sendInvoiceEmail
        ? await this.tryEmail(operation, "invoice")
        : undefined,
    );
  }

  async sendDocument(
    id: number,
    kind: DocumentKind,
  ): Promise<BillingEmailResult> {
    return this.documents.send(await this.load(id), kind);
  }

  /** Loads the operation, lets it decide, then stores the outcome atomically. */
  private async apply(
    id: number,
    decide: (operation: Operation, now: number) => void,
  ): Promise<OperationRecord> {
    const exists = this.operations.transaction((transaction) => {
      const stored = transaction.load(id);
      if (!stored) return false;
      const operation = Operation.rehydrate(stored.state);
      decide(operation, this.now());
      const { invoice } = operation.state;
      if (invoice && !stored.state.invoice) {
        const content = invoiceDocument(
          this.nextNumber(transaction, "invoice", invoice.issuedAt),
          invoice.issuedAt,
          stored.quote,
          () => transaction.subject(id),
        );
        transaction.insertDocument(id, content, invoice.issuedAt);
      }
      transaction.save(stored.state, operation.state);
      return true;
    });
    if (!exists) throw new OperationNotFoundError();
    return this.load(id);
  }

  /** Numbers are reserved in the issuing transaction, so a failure leaves no gap. */
  private nextNumber(
    transaction: OperationTransaction,
    kind: DocumentKind,
    issuedAt: number,
  ): string {
    const year = shopYear(issuedAt);
    return documentNumber(kind, year, transaction.nextSequence(kind, year));
  }

  private async load(id: number): Promise<OperationRecord> {
    return found(await this.operations.getOperation(id));
  }

  private async tryEmail(
    operation: OperationRecord,
    kind: DocumentKind,
  ): Promise<EmailOutcome> {
    try {
      const { sentAt } = await this.documents.send(operation, kind);
      return { status: "sent", kind, sentAt };
    } catch (error) {
      if (!(error instanceof BillingEmailError)) throw error;
      return {
        status: "failed",
        kind,
        code: error.code,
        message: error.message,
      };
    }
  }

  private async present(operation: OperationRecord, email?: EmailOutcome) {
    const [view] = await withEmailStatus(this.emails, [operation]);
    return email ? { ...view, email } : view;
  }
}

function optionalTimestamp(value: string | undefined): number | null {
  return value === undefined ? null : iso8601ToUtcTimestamp(value);
}
