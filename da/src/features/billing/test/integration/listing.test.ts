import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { ok } from "node:assert/strict";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { DataProtector } from "../../../../shared/crypto/DataProtector";
import {
  authSchema,
  clientsSchema,
  operationsSchema,
  storeInformationSchema,
  supportSchema,
} from "../../../../shared/database/db";
import { normalizeClient } from "../../../clients/domain/client";
import { DrizzleClientRepository } from "../../../clients/infrastructure/DrizzleClientRepository";
import { toOperationListItem } from "../../application/views";
import { OPERATION_TYPES } from "../../domain/vocabulary";
import { DrizzleOperationRepository } from "../../infrastructure/DrizzleOperationRepository";
import { createBillingIntegrationFixture } from "./helpers";

let fixture: ReturnType<typeof createBillingIntegrationFixture>;
beforeEach(async () => {
  fixture = createBillingIntegrationFixture("billing-listing");
  await fixture.reset();
});
afterEach(() => fixture?.cleanup());

const lines = [
  {
    description: "Service",
    quantity: "1",
    unitPrice: "10",
    vatRate: "0",
    total: "10",
  },
];
const date = "2026-10-05T12:00:00Z";

describe("billing summary queries", () => {
  it.each(OPERATION_TYPES)(
    "matches full-detail projections for %s across document states",
    async (type) => {
      const client = await fixture.clients.create(
        normalizeClient({
          firstname: "Ada",
          lastname: "Lovelace",
          email: "ada@example.test",
        }),
        fixture.admin.id,
      );
      const input = {
        clientId: client.id,
        type,
        date,
        lines,
        serviceStartAt: "2026-10-06T00:00:00Z",
        serviceEndAt: "2026-10-08T00:00:00Z",
      };
      for (const state of [
        "no_quote",
        "pending",
        "rejected",
        "accepted",
        "invoiced",
        "paid",
      ]) {
        const operation = await fixture.workflow.open({
          ...input,
          createQuote: state !== "no_quote",
        });
        ok(operation);
        if (state === "rejected")
          await fixture.workflow.rejectQuote(operation.id);
        if (["accepted", "invoiced", "paid"].includes(state))
          await fixture.workflow.acceptQuote(operation.id);
        if (["invoiced", "paid"].includes(state))
          await fixture.workflow.complete(operation.id);
        if (state === "paid")
          await fixture.workflow.recordPayment(operation.id, "cash");
      }
      const page = await fixture.repository.listOperations({
        type,
        page: 1,
        limit: 50,
      });
      expect(page.total).toBe(6);
      for (const summary of page.operations) {
        const detail = await fixture.repository.getOperation(summary.id);
        ok(detail);
        expect(summary).toEqual(toOperationListItem(detail));
      }
    },
  );

  it("uses four batched queries regardless of page size and decrypts each distinct client once", async () => {
    for (let clientIndex = 0; clientIndex < 2; clientIndex += 1) {
      const client = await fixture.clients.create(
        normalizeClient({
          firstname: "Ada",
          lastname: `Client${clientIndex}`,
          email: `ada${clientIndex}@example.test`,
        }),
        fixture.admin.id,
      );
      for (let index = 0; index < 12; index += 1) {
        await fixture.workflow.open({
          clientId: client.id,
          type: "repair",
          date,
          lines,
          createQuote: true,
        });
      }
    }
    const queries: string[] = [];
    const database = drizzle(fixture.database.sqlite, {
      schema: {
        ...authSchema,
        ...clientsSchema,
        ...operationsSchema,
        ...storeInformationSchema,
        ...supportSchema,
      },
      logger: {
        logQuery(query) {
          queries.push(query);
        },
      },
    });
    const protector = new DataProtector(Buffer.alloc(32, 31));
    const repository = new DrizzleOperationRepository(
      database,
      protector,
      new DrizzleClientRepository(database, protector),
    );
    const decryptClient = spyOn(protector, "createFieldProtector");
    const decryptPayload = spyOn(protector, "decrypt");
    try {
      for (const limit of [1, 10, 50]) {
        queries.length = 0;
        decryptClient.mockClear();
        decryptPayload.mockClear();
        const page = await repository.listOperations({ page: 1, limit });
        expect(page.operations).toHaveLength(Math.min(limit, 24));
        expect(queries).toHaveLength(4);
        const lineQueries = queries.filter((query) =>
          query.includes('"operation_lines"'),
        );
        expect(lineQueries).toHaveLength(1);
        expect(lineQueries[0]).not.toContain('"unit_price"');
        for (const query of queries) {
          expect(query).not.toContain('"encrypted_payload"');
        }
        expect(page.operations[0]?.lines).toEqual([
          { description: "Service", quantity: "1" },
        ]);
        expect(decryptClient).toHaveBeenCalledTimes(
          new Set(page.operations.map(({ clientId }) => clientId)).size,
        );
        expect(decryptPayload).not.toHaveBeenCalled();
      }
      queries.length = 0;
      expect(
        await repository.listOperations({ page: 100, limit: 10 }),
      ).toMatchObject({ operations: [], total: 24 });
      expect(queries).toHaveLength(2);
      const [first] = (await repository.listOperations({ page: 1, limit: 1 }))
        .operations;
      ok(first);
      const changedClientId = first.clientId;
      await fixture.clients.update(
        changedClientId,
        normalizeClient({
          firstname: "Updated",
          lastname: "Client",
          email: "updated@example.test",
        }),
        fixture.admin.id,
      );
      const refreshed = await repository.listOperations({
        clientId: changedClientId,
        page: 1,
        limit: 10,
      });
      expect(
        refreshed.operations.every(
          ({ client }) => client.firstname === "Updated",
        ),
      ).toBe(true);
    } finally {
      decryptClient.mockRestore();
      decryptPayload.mockRestore();
    }
  });
});
