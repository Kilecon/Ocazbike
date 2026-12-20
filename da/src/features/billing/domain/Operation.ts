import { iso8601ToUtcTimestamp } from "../../../kernel/iso8601";
import type { Money } from "../../../kernel/Money";
import {
  BillingOperationInputError,
  BillingWorkflowConflictError,
  IncompleteServicePeriodError,
  QuoteWithoutLinesError,
} from "./errors";
import {
  type BillingLine,
  type PricedLine,
  priceLines,
} from "./operationLines";
import type {
  InvoiceStatus,
  OperationStatus,
  OperationType,
  PaymentMethod,
  QuoteStatus,
} from "./vocabulary";

export interface Quote {
  status: QuoteStatus;
  statusChangedAt: number;
  total: Money;
}

export interface Invoice {
  status: InvoiceStatus;
  issuedAt: number;
  total: Money;
  paymentMethod: PaymentMethod | null;
  paidAt: number | null;
}

export interface OperationState {
  id: number;
  status: OperationStatus;
  /** Total of the current lines; billed when the operation has no quote. */
  linesTotal: Money;
  quote: Quote | null;
  /** Holds the payment once the operation is paid. */
  invoice: Invoice | null;
}

export interface OperationRequest {
  type: OperationType;
  createQuote?: boolean;
  /** ISO 8601 timestamps with a timezone. */
  serviceStartAt?: string;
  serviceEndAt?: string;
  lines?: readonly BillingLine[];
}

export interface OpeningPlan {
  status: Extract<OperationStatus, "pending" | "in_progress">;
  quote: Extract<QuoteStatus, "pending" | "accepted"> | null;
  /** The requested lines, priced by the shop's system. */
  lines: PricedLine[];
}

/**
 * An operation (repair, sale, purchase or rental) and its billing lifecycle:
 *
 *   open ──► pending ──accept──► in_progress ──complete──► payment_pending ──pay──► paid
 *    │          └──reject──► cancelled   ▲         └──(zero total)──► paid
 *    └──(no quote, or zero quote)────────┘
 *
 * Completing issues the invoice: from the accepted quote when there is one,
 * otherwise from the current lines. A zero invoice is settled immediately.
 */
export class Operation {
  private constructor(private readonly current: OperationState) {}

  static rehydrate(state: OperationState): Operation {
    return new Operation({
      ...state,
      quote: state.quote && { ...state.quote },
      invoice: state.invoice && { ...state.invoice },
    });
  }

  /** Checks a new operation request and decides where it starts. */
  static plan(request: OperationRequest): OpeningPlan {
    const lines = request.lines ?? [];
    if (request.createQuote && lines.length === 0) {
      throw new QuoteWithoutLinesError();
    }
    const hasStart = Boolean(request.serviceStartAt);
    if (
      (request.type === "rental" && !hasStart) ||
      hasStart !== Boolean(request.serviceEndAt)
    ) {
      throw new IncompleteServicePeriodError();
    }
    if (
      request.serviceStartAt &&
      request.serviceEndAt &&
      iso8601ToUtcTimestamp(request.serviceStartAt) >
        iso8601ToUtcTimestamp(request.serviceEndAt)
    ) {
      throw new BillingOperationInputError(
        "Service end date must not precede its start date",
      );
    }
    const priced = priceLines(lines);
    if (!request.createQuote) {
      return { status: "in_progress", quote: null, lines: priced.lines };
    }
    // Nothing to accept in a free quote: the work can start right away.
    return priced.total.isZero()
      ? { status: "in_progress", quote: "accepted", lines: priced.lines }
      : { status: "pending", quote: "pending", lines: priced.lines };
  }

  get state(): Readonly<OperationState> {
    return this.current;
  }

  acceptQuote(now: number): void {
    this.requireStatus(["pending"], "in_progress");
    this.decideQuote("accepted", now);
    this.current.status = "in_progress";
  }

  rejectQuote(now: number): void {
    this.requireStatus(["pending"], "cancelled");
    this.decideQuote("rejected", now);
    this.current.status = "cancelled";
  }

  complete(now: number): void {
    this.requireStatus(["in_progress"], "payment_pending");
    const invoice = this.issueInvoice(now);
    if (invoice.total.isZero()) this.settle("free", now);
    else this.current.status = "payment_pending";
  }

  recordPayment(method: PaymentMethod, now: number): void {
    this.requireStatus(["payment_pending"], "paid");
    if (method === "free") {
      throw new BillingWorkflowConflictError(
        "The free payment method requires a zero invoice total",
      );
    }
    this.settle(method, now);
  }

  private requireStatus(allowed: OperationStatus[], next: OperationStatus) {
    if (!allowed.includes(this.current.status)) {
      throw new BillingWorkflowConflictError(
        `Cannot change operation from ${this.current.status} to ${next}`,
      );
    }
  }

  private decideQuote(decision: "accepted" | "rejected", now: number) {
    const { quote } = this.current;
    if (!quote) {
      throw new BillingWorkflowConflictError("Required quote does not exist");
    }
    if (quote.status !== "pending") {
      throw new BillingWorkflowConflictError(
        "Only pending quotes can change status",
      );
    }
    quote.status = decision;
    quote.statusChangedAt = Math.max(now, quote.statusChangedAt + 1);
  }

  private issueInvoice(now: number): Invoice {
    const { quote } = this.current;
    if (quote && quote.status !== "accepted") {
      throw new BillingWorkflowConflictError(
        "An accepted quote is required before invoicing",
      );
    }
    const total = quote?.total ?? this.current.linesTotal;
    if (total.isNegative()) {
      throw new BillingWorkflowConflictError(
        "Invoice total cannot be negative",
      );
    }
    this.current.invoice = {
      status: "unpaid",
      issuedAt: now,
      total,
      paymentMethod: null,
      paidAt: null,
    };
    return this.current.invoice;
  }

  private settle(method: PaymentMethod, now: number) {
    const invoice = this.current.invoice;
    if (!invoice) throw new BillingWorkflowConflictError("Invoice is missing");
    const paidAt = Math.max(now, invoice.issuedAt);
    invoice.status = "paid";
    invoice.paymentMethod = method;
    invoice.paidAt = paidAt;
    this.current.status = "paid";
  }
}
