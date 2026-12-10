import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  setSystemTime,
} from "bun:test";
import { normalizeClient } from "../../../clients/domain/client";
import type { OpenOperationCommand } from "../../application/OperationWorkflow";
import { createBillingIntegrationFixture } from "./helpers";

const lines = [
  {
    description: "Révision",
    quantity: "1",
    unitPrice: "50",
    vatRate: "20",
  },
];

const numberOf = (
  operation: {
    snapshots: { kind: string; payload: Record<string, unknown> }[];
  } | null,
  kind: "quote" | "invoice",
) =>
  operation?.snapshots.find((snapshot) => snapshot.kind === kind)?.payload
    .documentNumber;

describe("document numbering", () => {
  let fixture: ReturnType<typeof createBillingIntegrationFixture>;
  let input: OpenOperationCommand;

  beforeEach(async () => {
    fixture = createBillingIntegrationFixture("billing-numbering");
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
      lines,
    };
  });
  afterEach(() => {
    setSystemTime();
    fixture?.cleanup();
  });

  const invoice = async () => {
    const operation = await fixture.workflow.open(input);
    return numberOf(
      await fixture.workflow.complete(operation?.id ?? 0),
      "invoice",
    );
  };

  it("numbers invoices and quotes without gaps, each kind on its own", async () => {
    setSystemTime(new Date("2026-10-05T12:00:00Z"));
    const quoted = await fixture.workflow.open({
      ...input,
      createQuote: true,
    });
    await fixture.workflow.open(input);
    expect(numberOf(quoted, "quote")).toBe("DEV202600001");
    expect(await invoice()).toBe("FAC202600001");
    expect(await invoice()).toBe("FAC202600002");
    expect(
      fixture.database.sqlite
        .query("SELECT document_number FROM invoices ORDER BY id")
        .all(),
    ).toEqual([
      { document_number: "FAC202600001" },
      { document_number: "FAC202600002" },
    ]);
  });

  it("follows the shop's year, in Europe/Paris", async () => {
    setSystemTime(new Date("2026-12-31T22:59:00Z"));
    expect(await invoice()).toBe("FAC202600001");
    setSystemTime(new Date("2026-12-31T23:00:00Z"));
    expect(await invoice()).toBe("FAC202700001");
  });

  it("leaves no gap when issuing an invoice fails", async () => {
    setSystemTime(new Date("2026-10-05T12:00:00Z"));
    const operation = await fixture.workflow.open(input);
    fixture.database.sqlite.run(
      "CREATE TRIGGER fail_invoice BEFORE INSERT ON invoices BEGIN SELECT RAISE(ABORT, 'Invoice creation failed'); END;",
    );
    await expect(fixture.workflow.complete(operation?.id ?? 0)).rejects.toThrow(
      "Invoice creation failed",
    );
    fixture.database.sqlite.run("DROP TRIGGER fail_invoice");
    expect(await invoice()).toBe("FAC202600001");
  });
});
