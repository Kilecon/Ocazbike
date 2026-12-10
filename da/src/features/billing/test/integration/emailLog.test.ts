import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { normalizeClient } from "../../../clients/domain/client";
import { EMAIL_RESERVATION_TIMEOUT_MS } from "../../application/ports";
import { DrizzleDocumentEmailLog } from "../../infrastructure/DrizzleDocumentEmailLog";
import { createBillingIntegrationFixture } from "./helpers";

const DAY = "2026-10-05";
const NOW = Date.UTC(2026, 9, 5, 12);

describe("billing email log SQLite", () => {
  let fixture: ReturnType<typeof createBillingIntegrationFixture>;
  let log: DrizzleDocumentEmailLog;
  let operationId: number;

  beforeEach(async () => {
    fixture = createBillingIntegrationFixture("billing-email-log");
    await fixture.reset();
    const client = await fixture.clients.create(
      normalizeClient({
        firstname: "Ada",
        lastname: "Lovelace",
        email: "ada@example.test",
      }),
      fixture.admin.id,
    );
    operationId = (
      await fixture.workflow.open({
        clientId: client.id,
        type: "repair",
        date: "2026-10-05T12:00:00Z",
      })
    ).id;
    log = new DrizzleDocumentEmailLog(fixture.database.database);
  });
  afterEach(() => fixture?.cleanup());

  it("only reports confirmed emails as sent", async () => {
    expect(await log.reserve(operationId, "quote", DAY, NOW)).toBeTrue();
    expect(await log.lastSentAt([operationId])).toEqual(new Map());
    await log.confirm(operationId, "quote", DAY);
    expect(await log.lastSentAt([operationId])).toEqual(
      new Map([[operationId, { quote: NOW }]]),
    );
    await log.release(operationId, "quote", DAY);
    expect(await log.reserve(operationId, "quote", DAY, NOW + 1)).toBeFalse();
  });

  it("takes over a reservation left by an interrupted delivery once expired", async () => {
    expect(await log.reserve(operationId, "invoice", DAY, NOW)).toBeTrue();
    const expiry = NOW + EMAIL_RESERVATION_TIMEOUT_MS;
    expect(await log.reserve(operationId, "invoice", DAY, expiry)).toBeFalse();
    expect(
      await log.reserve(operationId, "invoice", DAY, expiry + 1),
    ).toBeTrue();
    await log.confirm(operationId, "invoice", DAY);
    expect((await log.lastSentAt([operationId])).get(operationId)).toEqual({
      invoice: expiry + 1,
    });
  });
});
