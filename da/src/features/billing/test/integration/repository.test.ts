import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { ok } from "node:assert/strict";
import { normalizeClient } from "../../../clients/domain/client";
import type { OpenOperationCommand } from "../../application/OperationWorkflow";
import {
  BillingOperationInputError,
  BillingWorkflowConflictError,
  ClientNotFoundError,
  OperationNotFoundError,
} from "../../domain/errors";
import { OPERATION_TYPES } from "../../domain/vocabulary";
import { createBillingIntegrationFixture } from "./helpers";

let fixture: ReturnType<typeof createBillingIntegrationFixture>;
let input: OpenOperationCommand;

beforeEach(async () => {
  fixture = createBillingIntegrationFixture("billing-repository");
  await fixture.reset();
  const client = await fixture.clients.create(
    normalizeClient({
      firstname: "Ada",
      lastname: "Lovelace",
      email: "ada@example.test",
    }),
    fixture.admin.id,
  );
  input = {
    clientId: client.id,
    type: "repair",
    date: "2026-10-05T12:00:00Z",
    lines: [
      {
        description: "Service",
        quantity: "1",
        unitPrice: "10",
        vatRate: "0",
        total: "10",
      },
    ],
  };
});
afterEach(() => fixture?.cleanup());

const documentCount = async () =>
  (await fixture.repository.listOperations({ page: 1, limit: 1 })).total;

describe("billing repository SQLite", () => {
  it("refuses every missing operation or client without creating documents", async () => {
    const { repository, workflow } = fixture;
    expect(await repository.getOperation(999)).toBeNull();
    for (const step of [
      () => workflow.acceptQuote(999),
      () => workflow.rejectQuote(999),
      () => workflow.complete(999),
      () => workflow.recordPayment(999, "cash"),
    ])
      await expect(step()).rejects.toBeInstanceOf(OperationNotFoundError);
    await expect(
      workflow.open({ ...input, clientId: 999 }),
    ).rejects.toBeInstanceOf(ClientNotFoundError);
    expect(
      await repository.listOperations({ page: 1, limit: 10 }),
    ).toMatchObject({ operations: [], total: 0 });
  });

  it.each(OPERATION_TYPES)(
    "rejects reversed %s periods without writes",
    async (type) => {
      await expect(
        fixture.workflow.open({
          ...input,
          type,
          serviceStartAt: "2026-10-08T00:00:00Z",
          serviceEndAt: "2026-10-06T00:00:00Z",
        }),
      ).rejects.toBeInstanceOf(BillingOperationInputError);
      expect(await documentCount()).toBe(0);
    },
  );

  it.each([
    { quantity: "0" },
    { unitPrice: "-10" },
    { unitPrice: "10.001" },
    { vatRate: "100.01" },
  ])(
    "rejects invalid billing amounts or excessive discounts %p atomically",
    async (fields) => {
      await expect(
        fixture.workflow.open({
          ...input,
          lines: [
            {
              description: "Service",
              quantity: "1",
              unitPrice: "10",
              vatRate: "0",
              total: "10",
              ...fields,
            },
          ],
        }),
      ).rejects.toBeInstanceOf(BillingOperationInputError);
      expect(await documentCount()).toBe(0);
    },
  );

  it("prices every line itself, ignoring the totals it receives", async () => {
    const operation = await fixture.workflow.open({
      ...input,
      lines: [
        {
          description: "Câble",
          quantity: "3",
          unitPrice: "1.05",
          vatRate: "20",
          total: "999",
        },
        {
          description: "Remise",
          quantity: "1.5",
          unitPrice: "-0.67",
          vatRate: "0",
          total: "0",
        },
      ],
    });
    // 3 × 1.05 × 1.2 = 3.78; 1.5 × -0.67 = -1.005, rounded away from zero.
    expect(operation?.lines.map(({ total }) => total)).toEqual([
      "3.78",
      "-1.01",
    ]);
  });

  it.each(["card", "cheque", "bank_transfer", "cash"] as const)(
    "settles a nonzero invoice with %s once, preserving its JSON",
    async (method) => {
      const created = await fixture.workflow.open(input);
      expect(created).not.toBeNull();
      ok(created);
      const id = created.id;
      const completed = await fixture.workflow.complete(id);
      ok(completed);
      const payload = completed.snapshots[0].payload;
      await expect(
        fixture.workflow.recordPayment(id, "free"),
      ).rejects.toBeInstanceOf(BillingWorkflowConflictError);
      expect((await fixture.repository.getOperation(id))?.status).toBe(
        "payment_pending",
      );
      const paid = await fixture.workflow.recordPayment(id, method);
      expect(paid).toMatchObject({ status: "paid", paymentMethod: method });
      ok(paid);
      expect(paid.snapshots[0]).toMatchObject({
        status: "paid",
        paymentMethod: method,
        paidAt: expect.any(Number),
        payload,
      });
      await expect(
        fixture.workflow.recordPayment(id, method),
      ).rejects.toBeInstanceOf(BillingWorkflowConflictError);
      expect(
        (await fixture.repository.getOperation(id))?.snapshots,
      ).toHaveLength(1);
    },
  );
});
