import { describe, expect, it } from "bun:test";
import { Money } from "../../../../kernel/Money";
import {
  BillingOperationInputError,
  BillingWorkflowConflictError,
} from "../../domain/errors";
import { Operation, type OperationState } from "../../domain/Operation";

const NOW = 1_800_000_000_000;
const line = (total: string, unitPrice = total) => ({
  description: "Révision",
  quantity: "1",
  unitPrice,
  vatRate: "20",
  total,
});

function operation(state: Partial<OperationState>): Operation {
  return Operation.rehydrate({
    id: 1,
    status: "in_progress",
    linesTotal: Money.parse("60"),
    quote: null,
    invoice: null,
    ...state,
  });
}

describe("Operation.plan", () => {
  it.each([
    [{ createQuote: false, lines: [line("60")] }, "in_progress", null],
    [{ createQuote: true, lines: [line("60")] }, "pending", "pending"],
    [
      { createQuote: true, lines: [line("10"), line("-10")] },
      "in_progress",
      "accepted",
    ],
  ] as const)("starts %p as %s with quote %s", (request, status, quote) => {
    expect(Operation.plan({ type: "repair", ...request })).toMatchObject({
      status,
      quote,
    });
  });

  it.each([
    [{ type: "repair", createQuote: true, lines: [] }, "INVALID_QUOTE"],
    [{ type: "rental" }, "INVALID_SERVICE_PERIOD"],
    [
      { type: "repair", serviceStartAt: "2026-10-06T00:00:00Z" },
      "INVALID_SERVICE_PERIOD",
    ],
    [
      {
        type: "rental",
        serviceStartAt: "2026-10-08T00:00:00Z",
        serviceEndAt: "2026-10-06T00:00:00Z",
      },
      "INVALID_OPERATION_INPUT",
    ],
    [{ type: "sale", lines: [line("-20")] }, "INVALID_OPERATION_INPUT"],
    [
      { type: "sale", lines: [{ ...line("20"), vatRate: "100.01" }] },
      "INVALID_OPERATION_INPUT",
    ],
  ] as const)("rejects %p with %s", (request, code) => {
    expect(() => Operation.plan(request)).toThrow(
      expect.objectContaining({ code }),
    );
    expect(() => Operation.plan(request)).toThrow(BillingOperationInputError);
  });
});

describe("Operation lifecycle", () => {
  it("bills the accepted quote, not the lines edited afterwards", () => {
    const op = operation({
      status: "pending",
      linesTotal: Money.parse("999"),
      quote: {
        status: "pending",
        statusChangedAt: NOW + 5,
        total: Money.parse("60"),
      },
    });

    op.acceptQuote(NOW);
    expect(op.state.quote).toMatchObject({
      status: "accepted",
      statusChangedAt: NOW + 6,
    });
    op.complete(NOW + 10);
    expect(op.state.status).toBe("payment_pending");
    expect(op.state.invoice?.total).toEqual(Money.parse("60"));

    op.recordPayment("card", NOW + 20);
    expect(op.state).toMatchObject({
      status: "paid",
      invoice: { status: "paid", paymentMethod: "card", paidAt: NOW + 20 },
    });
  });

  it("settles a zero invoice as soon as the operation is completed", () => {
    const op = operation({ linesTotal: Money.ZERO });
    op.complete(NOW);
    expect(op.state).toMatchObject({
      status: "paid",
      invoice: { status: "paid", paymentMethod: "free", paidAt: NOW },
    });
  });

  it("cancels the operation when the quote is rejected", () => {
    const op = operation({
      status: "pending",
      quote: { status: "pending", statusChangedAt: NOW, total: Money.ZERO },
    });
    op.rejectQuote(NOW + 1);
    expect(op.state.status).toBe("cancelled");
    expect(() => op.complete(NOW + 2)).toThrow(BillingWorkflowConflictError);
  });

  it.each<[string, (op: Operation) => void, Partial<OperationState>]>([
    [
      "refuses the free method for a billed amount",
      (op) => op.recordPayment("free", NOW),
      {
        status: "payment_pending",
        invoice: {
          status: "unpaid",
          issuedAt: NOW,
          total: Money.parse("60"),
          paymentMethod: null,
          paidAt: null,
        },
      },
    ],
    [
      "refuses to invoice an unaccepted quote",
      (op) => op.complete(NOW),
      {
        quote: {
          status: "rejected",
          statusChangedAt: NOW,
          total: Money.ZERO,
        },
      },
    ],
    [
      "refuses to pay before completion",
      (op) => op.recordPayment("cash", NOW),
      {},
    ],
  ])("%s", (_name, act, state) => {
    const op = operation(state);
    const before = structuredClone(op.state);
    expect(() => act(op)).toThrow(BillingWorkflowConflictError);
    expect(op.state).toEqual(before);
  });

  it("never reuses the state it was rehydrated from", () => {
    const state: OperationState = {
      id: 1,
      status: "pending",
      linesTotal: Money.ZERO,
      quote: { status: "pending", statusChangedAt: NOW, total: Money.ZERO },
      invoice: null,
    };
    Operation.rehydrate(state).acceptQuote(NOW + 1);
    expect(state.quote?.status).toBe("pending");
    expect(state.status).toBe("pending");
  });
});
