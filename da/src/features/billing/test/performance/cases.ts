import { expect } from "bun:test";
import { ok } from "node:assert/strict";
import type { PerformanceCase, PerformanceContext } from "./harness";
import { makeInput } from "./harness";

async function pending(context: PerformanceContext, index: number) {
  const operation = await context.workflow.open({
    ...makeInput(context.clientId, index),
    createQuote: true,
  });
  expect(operation?.status).toBe("pending");
  ok(operation);
  return operation.id;
}

async function ongoing(context: PerformanceContext, index: number) {
  const operation = await context.workflow.open(
    makeInput(context.clientId, index),
  );
  expect(operation?.status).toBe("in_progress");
  ok(operation);
  return operation.id;
}

async function invoiced(context: PerformanceContext, index: number) {
  const id = await ongoing(context, index);
  await context.workflow.complete(id);
  return id;
}

export const cases: PerformanceCase[] = [
  {
    operation: "countOperations",
    run: ({ repository }) => repository.countOperations(),
  },
  {
    operation: "getOperation",
    run: ({ repository }, id) => repository.getOperation(id),
  },
  {
    operation: "listOperations",
    run: ({ repository }) =>
      repository.listOperations({
        type: "repair",
        statuses: ["pending"],
        page: 1,
        limit: 10,
      }),
  },
  {
    operation: "listOperations.clientId",
    run: ({ repository, clientId }) =>
      repository.listOperations({
        clientId,
        type: "repair",
        page: 1,
        limit: 10,
      }),
  },
  {
    operation: "listOperations.search",
    run: ({ repository }) =>
      repository.listOperations({
        search: "Billing Performance",
        page: 1,
        limit: 10,
      }),
  },
  {
    operation: "createOperation",
    run: ({ workflow, clientId }, _id, index) =>
      workflow.open({
        ...makeInput(clientId, index),
        createQuote: true,
      }),
  },
  {
    operation: "acceptQuote",
    prepare: pending,
    run: ({ workflow }, id) => workflow.acceptQuote(id),
  },
  {
    operation: "rejectQuote",
    prepare: pending,
    run: ({ workflow }, id) => workflow.rejectQuote(id),
  },
  {
    operation: "completeOperation",
    prepare: ongoing,
    run: ({ workflow }, id) => workflow.complete(id),
  },
  {
    operation: "payOperation",
    prepare: invoiced,
    run: ({ workflow }, id) => workflow.recordPayment(id, "cash"),
  },
];
