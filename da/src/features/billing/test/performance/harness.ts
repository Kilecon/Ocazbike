import { expect } from "bun:test";
import { ok } from "node:assert/strict";
import { DataProtector } from "../../../../shared/crypto/DataProtector";
import { createTestDatabase } from "../../../../tests-helpers/testDatabase";
import { normalizeClient } from "../../../clients/domain/client";
import { DrizzleClientRepository } from "../../../clients/infrastructure/DrizzleClientRepository";
import type {
  OpenOperationCommand,
  OperationWorkflow,
} from "../../application/OperationWorkflow";
import { DrizzleOperationRepository } from "../../infrastructure/DrizzleOperationRepository";
import { operationWorkflow } from "../fakes/operationWorkflow";

export const SAMPLES = 100;
export const OPERATIONS_PER_SAMPLE = 10;
export const ITERATIONS = SAMPLES * OPERATIONS_PER_SAMPLE;
export const P99_LIMIT_MS = 25;

export interface PerformanceContext {
  database: ReturnType<typeof createTestDatabase>;
  repository: DrizzleOperationRepository;
  workflow: OperationWorkflow;
  clientId: number;
  operationId: number;
}

export interface Measurement {
  operation: string;
  iterations: number;
  meanMs: number;
  p99Ms: number;
  documentRows: string;
  quoteRows: string;
  invoiceRows: string;
}

export interface PerformanceCase {
  operation: string;
  prepare?: (context: PerformanceContext, index: number) => Promise<number>;
  run: (
    context: PerformanceContext,
    id: number,
    index: number,
  ) => Promise<unknown>;
}

export function makeInput(clientId: number, index = 0): OpenOperationCommand {
  return {
    clientId,
    type: "repair",
    date: "2026-10-05T12:00:00Z",
    comment: `Benchmark ${index}`,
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
}

export async function createPerformanceContext(): Promise<PerformanceContext> {
  const database = createTestDatabase("billing-performance");
  try {
    expect(database.sqlite.query("PRAGMA journal_mode").get()).toEqual({
      journal_mode: "wal",
    });
    const protector = new DataProtector(Buffer.alloc(32, 31));
    const clients = new DrizzleClientRepository(database.database, protector);
    const actor = database.sqlite
      .query(
        "INSERT INTO users (email, email_lookup_hash, encryption_salt, password_hash) VALUES (?, ?, ?, ?) RETURNING id",
      )
      .get(
        "benchmark@example.test",
        "benchmark-lookup",
        "benchmark-salt",
        "benchmark-hash",
      ) as {
      id: number;
    };
    const client = await clients.create(
      normalizeClient({
        firstname: "Billing",
        lastname: "Performance",
        email: "billing-performance@example.test",
      }),
      actor.id,
    );
    const repository = new DrizzleOperationRepository(
      database.database,
      protector,
      clients,
    );
    const workflow = operationWorkflow(repository);
    const operations = await Promise.all(
      Array.from({ length: 250 }, (_, index) =>
        workflow.open({
          ...makeInput(client.id, index),
          createQuote: true,
        }),
      ),
    );
    operations.forEach((operation) => {
      expect(operation).not.toBeNull();
      ok(operation);
    });
    const firstOperation = operations[0];
    ok(firstOperation);
    const operationId = firstOperation.id;
    return {
      database,
      repository,
      workflow,
      clientId: client.id,
      operationId,
    };
  } catch (error) {
    database.cleanup();
    throw error;
  }
}

function rowRange(counts: number[]): string {
  const minimum = Math.min(...counts);
  const maximum = Math.max(...counts);
  return minimum === maximum ? String(minimum) : `${minimum}-${maximum}`;
}

export async function measure(
  context: PerformanceContext,
  benchmark: PerformanceCase,
): Promise<Measurement> {
  const samples: number[] = [];
  const documents: number[] = [];
  const quotes: number[] = [];
  const invoices: number[] = [];
  const runSample = async (sample: number): Promise<void> => {
    if (sample >= SAMPLES) return;
    const first = sample * OPERATIONS_PER_SAMPLE;
    const ids: number[] = [];
    const runPrepareOffset = async (offset: number): Promise<void> => {
      if (offset >= OPERATIONS_PER_SAMPLE) return;
      ids.push(
        benchmark.prepare
          ? await benchmark.prepare(context, first + offset)
          : context.operationId,
      );
      await runPrepareOffset(offset + 1);
    };
    await runPrepareOffset(0);
    const sizes = context.database.sqlite
      .query(
        `SELECT (SELECT COUNT(*) FROM operations) AS documents,
              (SELECT COUNT(*) FROM quotes) AS quotes,
              (SELECT COUNT(*) FROM invoices) AS invoices`,
      )
      .get() as { documents: number; quotes: number; invoices: number };
    documents.push(sizes.documents);
    quotes.push(sizes.quotes);
    invoices.push(sizes.invoices);
    const start = performance.now();
    const runActionOffset = async (offset: number): Promise<void> => {
      if (offset >= OPERATIONS_PER_SAMPLE) return;
      await benchmark.run(context, ids[offset], first + offset);
      await runActionOffset(offset + 1);
    };
    await runActionOffset(0);
    samples.push((performance.now() - start) / OPERATIONS_PER_SAMPLE);
    await runSample(sample + 1);
  };
  await runSample(0);
  samples.sort((left, right) => left - right);
  return {
    operation: benchmark.operation,
    iterations: ITERATIONS,
    meanMs: samples.reduce((sum, sample) => sum + sample, 0) / SAMPLES,
    p99Ms: samples[Math.ceil(SAMPLES * 0.99) - 1],
    documentRows: rowRange(documents),
    quoteRows: rowRange(quotes),
    invoiceRows: rowRange(invoices),
  };
}
