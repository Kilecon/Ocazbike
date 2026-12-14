import { beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../../../../appFactory";
import { iso8601ToUtcTimestamp } from "../../../../kernel/iso8601";
import { Money } from "../../../../kernel/Money";
import { unconfiguredMailer } from "../../../../shared/mail/Mailer";
import { GotenbergPdfRenderer } from "../../../../shared/pdf/GotenbergPdfRenderer";
import { accessTokenFrom } from "../../../../tests-helpers/authCookies";
import type {
  PasswordHasher,
  RefreshSession,
  RefreshSessionRepository,
} from "../../../auth/application/ports";
import type { User } from "../../../auth/domain/model";
import { loadAuthConfig } from "../../../auth/infrastructure/config";
import type {
  OperationFilters,
  OperationRepository,
  OperationTransaction,
} from "../../application/ports";
import {
  type DocumentSnapshot,
  emptyOperationCounts,
  type OperationData,
  type OperationPage,
  type OperationRecord,
  toOperationListItem,
} from "../../application/views";
import { type DocumentContent, documentTotal } from "../../domain/documents";
import {
  ACTIVE_OPERATION_STATUSES,
  type InvoiceStatus,
  OPERATION_TYPES,
  type OperationStatus,
  type PaymentMethod,
  type QuoteStatus,
} from "../../domain/vocabulary";
import { InMemoryDocumentEmailLog } from "../fakes/InMemoryDocumentEmailLog";

class MemorySessions implements RefreshSessionRepository {
  create(_session: RefreshSession): Promise<void> {
    return Promise.resolve();
  }
  async findById(_id: string): Promise<RefreshSession | null> {
    return null;
  }
  revoke(_id: string): Promise<void> {
    return Promise.resolve();
  }
  revokeAllForUser(_userId: number): Promise<void> {
    return Promise.resolve();
  }
  delete(_id: string): Promise<void> {
    return Promise.resolve();
  }
  deleteAllForUser(_userId: number): Promise<void> {
    return Promise.resolve();
  }
  limitActiveSessions(): Promise<void> {
    return Promise.resolve();
  }
}

function setUpdatedAt(user: User, timestamp?: number): void {
  const timestampMs = timestamp ?? Date.now();
  user.updatedAtEpochMs = timestampMs;
}

function setLastLoginAt(user: User, timestamp?: number): void {
  const timestampMs = timestamp ?? Date.now();
  user.lastLoginAtEpochMs = timestampMs;
  setUpdatedAt(user, timestampMs);
}

interface MemoryQuote {
  content: DocumentContent;
  status: QuoteStatus;
  issuedAt: number;
  statusChangedAt: number;
}

interface MemoryInvoice {
  content: DocumentContent;
  status: InvoiceStatus;
  issuedAt: number;
  paymentMethod: PaymentMethod | null;
  paidAt: number | null;
}

/** Plain in-memory storage: every decision is left to the real workflow. */
class MemoryOperations implements OperationRepository {
  readonly operations: OperationData[] = [];
  private quotes = new Map<number, MemoryQuote>();
  private invoices = new Map<number, MemoryInvoice>();
  private sequences = new Map<string, number>();
  private nextId = 1;

  transaction<T>(work: (operations: OperationTransaction) => T): T {
    const backup = structuredClone({
      operations: this.operations,
      quotes: this.quotes,
      invoices: this.invoices,
      sequences: this.sequences,
    });
    try {
      return work(this.storage);
    } catch (error) {
      this.operations.splice(0, this.operations.length, ...backup.operations);
      this.quotes = backup.quotes;
      this.invoices = backup.invoices;
      this.sequences = backup.sequences;
      throw error;
    }
  }

  private readonly storage: OperationTransaction = {
    clientExists: (clientId) => clientId === 42,
    insertOperation: (operation) => {
      const id = this.nextId++;
      this.operations.push({
        id,
        clientId: operation.clientId,
        type: operation.type,
        date: operation.date,
        comment: operation.comment,
        status: operation.status,
        serviceStartAt: operation.serviceStartAt,
        serviceEndAt: operation.serviceEndAt,
        paymentMethod: null,
        paidAt: null,
        lines: operation.lines.map((line, index) => ({
          ...line,
          id: index + 1,
          operationId: id,
        })),
      });
      return id;
    },
    load: (id) => {
      const document = this.operations.find((item) => item.id === id);
      if (!document) return null;
      const quote = this.quotes.get(id);
      const invoice = this.invoices.get(id);
      return {
        quote: quote?.content ?? null,
        state: {
          id,
          status: document.status as OperationStatus,
          linesTotal: Money.sum(
            document.lines.map(({ total }) => Money.parse(total)),
          ),
          quote: quote
            ? {
                status: quote.status,
                statusChangedAt: quote.statusChangedAt,
                total: documentTotal(quote.content),
              }
            : null,
          invoice: invoice
            ? {
                status: invoice.status,
                issuedAt: invoice.issuedAt,
                total: documentTotal(invoice.content),
                paymentMethod: invoice.paymentMethod,
                paidAt: invoice.paidAt,
              }
            : null,
        },
      };
    },
    subject: (id) => {
      const operation = this.asOperation(this.find(id));
      return {
        operationId: id,
        type: operation.type,
        date: operation.date,
        serviceStartAt: operation.serviceStartAt,
        serviceEndAt: operation.serviceEndAt,
        comment: operation.comment,
        client: operation.client,
        lines: operation.lines.map(
          ({ id: _id, operationId: _documentId, ...line }) => line,
        ),
      };
    },
    nextSequence: (kind, year) => {
      const next = (this.sequences.get(`${kind}:${year}`) ?? 0) + 1;
      this.sequences.set(`${kind}:${year}`, next);
      return next;
    },
    insertDocument: (id, content, issuedAt, quoteStatus = "pending") => {
      if (content.documentKind === "quote") {
        this.quotes.set(id, {
          content,
          status: quoteStatus,
          issuedAt,
          statusChangedAt: issuedAt,
        });
      } else {
        this.invoices.set(id, {
          content,
          status: "unpaid",
          issuedAt,
          paymentMethod: null,
          paidAt: null,
        });
      }
    },
    save: (_before, after) => {
      const quote = this.quotes.get(after.id);
      if (quote && after.quote) {
        quote.status = after.quote.status;
        quote.statusChangedAt = after.quote.statusChangedAt;
      }
      const invoice = this.invoices.get(after.id);
      if (invoice && after.invoice) {
        invoice.status = after.invoice.status;
        invoice.paymentMethod = after.invoice.paymentMethod;
        invoice.paidAt = after.invoice.paidAt;
      }
      const document = this.find(after.id);
      document.status = after.status;
      document.paymentMethod = after.invoice?.paymentMethod ?? null;
      document.paidAt = after.invoice?.paidAt ?? null;
    },
  };

  async countOperations() {
    const counts = emptyOperationCounts();
    for (const document of this.operations) {
      const type = OPERATION_TYPES.find((value) => value === document.type);
      const status = ACTIVE_OPERATION_STATUSES.find(
        (value) => value === document.status,
      );
      if (type && status) counts[type][status] += 1;
    }
    return counts;
  }

  async listOperations(input: OperationFilters): Promise<OperationPage> {
    const filtered = this.operations
      .map((document) => this.asOperation(document))
      .filter(
        (operation) =>
          (!input.clientId || operation.clientId === input.clientId) &&
          (!input.type || operation.type === input.type) &&
          (!input.statuses?.length ||
            input.statuses.some((status) => status === operation.status)) &&
          (!input.search ||
            `${operation.client.firstname} ${operation.client.lastname} ${operation.client.email}`
              .toLowerCase()
              .includes(input.search.toLowerCase())),
      );
    const offset = (input.page - 1) * input.limit;
    return {
      operations: filtered
        .slice(offset, offset + input.limit)
        .map((operation) => toOperationListItem(operation)),
      page: input.page,
      limit: input.limit,
      total: filtered.length,
    };
  }

  async getOperation(id: number): Promise<OperationRecord | null> {
    const document = this.operations.find((item) => item.id === id);
    return document ? this.asOperation(document) : null;
  }

  private find(id: number): OperationData {
    const document = this.operations.find((item) => item.id === id);
    if (!document) throw new Error(`Operation ${id} is missing`);
    return document;
  }

  private asOperation(document: OperationData): OperationRecord {
    const quote = this.quotes.get(document.id);
    const invoice = this.invoices.get(document.id);
    const snapshots: DocumentSnapshot[] = [];
    if (quote) {
      snapshots.push({
        kind: "quote",
        status: quote.status,
        payload: quote.content,
        createdAt: quote.issuedAt,
        updatedAt: quote.statusChangedAt,
      });
    }
    if (invoice) {
      snapshots.push({
        kind: "invoice",
        status: invoice.status,
        payload: invoice.content,
        createdAt: invoice.issuedAt,
        updatedAt: invoice.paidAt ?? invoice.issuedAt,
        paymentMethod: invoice.paymentMethod,
        paidAt: invoice.paidAt,
      });
    }
    return {
      ...document,
      client: {
        id: document.clientId,
        firstname: "Client",
        lastname: String(document.clientId),
        email: "client@example.com",
        phonenumber: "06 00 00 00 00",
        address: null,
        addressComplement: null,
        isProfessional: false,
        companyName: null,
        siret: null,
      },
      snapshots,
    };
  }
}

const config = loadAuthConfig({
  JWT_SECRET: "b".repeat(32),
  SPA_APP_ID: "billing-spa",
  BCRYPT_ROUNDS: "4",
});
const passwords: PasswordHasher = {
  hash: async (password) => `hashed:${password}`,
  compare: async (password, hash) => hash === `hashed:${password}`,
};
const admin: User = {
  id: 1,
  email: "billing-admin@example.com",
  firstname: "Billing",
  lastname: "Admin",
  passwordHash: await passwords.hash("password"),
  role: "Admin",
  isActive: true,
  mustChangePassword: false,
  lastLoginAtEpochMs: null,
  createdAtEpochMs: Date.UTC(2026, 0, 1),
  updatedAtEpochMs: Date.UTC(2026, 0, 1),
};
const regularUser: User = {
  ...admin,
  id: 2,
  email: "billing-user@example.com",
  role: "Subadmin",
};
const memoryOperations = new MemoryOperations();
const emailLog = new InMemoryDocumentEmailLog();
const app = createApp(config, {
  users: {
    async findByEmail(email) {
      return [admin, regularUser].find((user) => user.email === email) ?? null;
    },
    async findById(id) {
      return [admin, regularUser].find((user) => user.id === id) ?? null;
    },
    async create(createdUser) {
      return { ...createdUser, id: 3 };
    },
    async updatePassword(id, passwordHash, timestamp, mustChange = false) {
      const user = [admin, regularUser].find(
        (candidate) => candidate.id === id,
      );
      if (user) {
        user.passwordHash = passwordHash;
        user.mustChangePassword = mustChange;
        setUpdatedAt(user, timestamp);
      }
    },
    async setRole(id, role, timestamp) {
      const user = [admin, regularUser].find(
        (candidate) => candidate.id === id,
      );
      if (user) {
        user.role = role;
        setUpdatedAt(user, timestamp);
      }
    },
    async setActive(id, isActive, timestamp) {
      const user = [admin, regularUser].find(
        (candidate) => candidate.id === id,
      );
      if (user) {
        user.isActive = isActive;
        setUpdatedAt(user, timestamp);
      }
    },
    async list(activeOnly = true) {
      return [admin, regularUser]
        .filter((candidate) => !activeOnly || candidate.isActive)
        .map(({ passwordHash: _hash, ...user }) => user);
    },
    async countByStatus() {
      const all = [admin, regularUser];
      const active = all.filter((user) => user.isActive).length;
      return { all: all.length, active, inactive: all.length - active };
    },
    async recordLogin(id, timestamp) {
      const user = [admin, regularUser].find(
        (candidate) => candidate.id === id,
      );
      if (user) {
        setLastLoginAt(user, timestamp);
      }
    },
    async recordLogout(id, timestamp) {
      const user = [admin, regularUser].find(
        (candidate) => candidate.id === id,
      );
      if (user) {
        setUpdatedAt(user, timestamp);
      }
    },
  },
  sessions: new MemorySessions(),
  passwords,
  billing: {
    operations: memoryOperations,
    emailLog,
    mailer: unconfiguredMailer,
    pdfRenderer: new GotenbergPdfRenderer(undefined),
  },
});

const baseHeaders = {
  "X-App-Id": "billing-spa",
  "Content-Type": "application/json",
};

async function accessToken(email: string): Promise<string> {
  const response = await app.handle(
    new Request("http://localhost/auth/login", {
      method: "POST",
      headers: baseHeaders,
      body: JSON.stringify({ email, password: "password" }),
    }),
  );
  return accessTokenFrom(response);
}

beforeEach(() => {
  memoryOperations.operations.length = 0;
});

describe("billing document HTTP contract", () => {
  const input = {
    clientId: 42,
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
  const request = (
    path: string,
    headers: HeadersInit,
    method = "GET",
    body?: unknown,
  ) =>
    app.handle(
      new Request(`http://localhost${path}`, {
        method,
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    );

  const authenticatedRoutes: [string, string, unknown][] = [
    ["GET", "/operations", undefined],
    ["GET", "/operations/counts", undefined],
    ["GET", "/operations/1", undefined],
    ["POST", "/operations", input],
    ...["accept", "reject", "complete", "pay"].map(
      (action): [string, string, unknown] => [
        "POST",
        `/operations/1/${action}`,
        action === "pay" ? { method: "cash" } : undefined,
      ],
    ),
  ];
  it.each(authenticatedRoutes)(
    "requires authentication for %s %s",
    async (method, path, body) => {
      const response = await request(path, baseHeaders, method, body);
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({
        code: "UNAUTHORIZED",
        message: "Not authenticated",
      });
    },
  );

  it.each(["", "access_token=invalid"])(
    "rejects missing or invalid access tokens on counts (%s)",
    async (cookie) => {
      const response = await request("/operations/counts", {
        ...baseHeaders,
        Cookie: cookie,
      });
      expect(response.status).toBe(401);
      expect((await response.json()).code).toBe(
        cookie ? "INVALID_AUTH_TOKEN" : "UNAUTHORIZED",
      );
    },
  );

  it.each([
    "page=0",
    "limit=0",
    "limit=51",
    "clientId=0",
    "type=unknown",
    "status=unknown",
    "status=pending,unknown",
    "search=",
    `search=${"x".repeat(101)}`,
  ])("rejects invalid list query %s", async (query) => {
    const response = await request(`/operations?${query}`, {
      ...baseHeaders,
      Cookie: `access_token=${await accessToken(admin.email)}`,
    });
    expect(response.status).toBe(400);
    expect(memoryOperations.operations).toHaveLength(0);
  });

  it.each([
    { clientId: 0 },
    { type: "unknown" },
    { date: "2026-10-05T12:00:00" },
    { createQuote: "true" },
    { lines: [{ ...input.lines[0], description: "" }] },
    { lines: [{ ...input.lines[0], quantity: "-1" }] },
    { lines: [{ ...input.lines[0], unitPrice: "10.001" }] },
    { lines: Array.from({ length: 101 }, () => input.lines[0]) },
  ])("rejects invalid creation fields %p", async (fields) => {
    const response = await request(
      "/operations",
      {
        ...baseHeaders,
        Cookie: `access_token=${await accessToken(admin.email)}`,
      },
      "POST",
      { ...input, ...fields },
    );
    expect(response.status).toBe(400);
    expect(memoryOperations.operations).toHaveLength(0);
  });

  it.each([
    [{ createQuote: true, lines: [] }, "INVALID_QUOTE"],
    [{ serviceStartAt: "2026-10-06T00:00:00Z" }, "INVALID_SERVICE_PERIOD"],
    [{ type: "rental" }, "INVALID_SERVICE_PERIOD"],
  ] as const)(
    "returns the documented creation error for %p",
    async (fields, code) => {
      const response = await request(
        "/operations",
        {
          ...baseHeaders,
          Cookie: `access_token=${await accessToken(admin.email)}`,
        },
        "POST",
        { ...input, ...fields },
      );
      expect(response.status).toBe(400);
      expect((await response.json()).code).toBe(code);
      expect(memoryOperations.operations).toHaveLength(0);
    },
  );

  it.each(["accept", "reject", "complete", "pay"])(
    "returns the documented missing-operation error for %s",
    async (action) => {
      const response = await request(
        `/operations/999/${action}`,
        {
          ...baseHeaders,
          Cookie: `access_token=${await accessToken(admin.email)}`,
        },
        "POST",
        action === "pay" ? { method: "cash" } : undefined,
      );
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({
        code: "OPERATION_NOT_FOUND",
        message: "Operation not found",
      });
    },
  );

  it("returns documented missing client and detail errors", async () => {
    const headers = {
      ...baseHeaders,
      Cookie: `access_token=${await accessToken(admin.email)}`,
    };
    for (const [path, method, body, code] of [
      ["/operations/999", "GET", undefined, "OPERATION_NOT_FOUND"],
      ["/operations", "POST", { ...input, clientId: 999 }, "CLIENT_NOT_FOUND"],
    ] as const) {
      const response = await request(path, headers, method, body);
      expect(response.status).toBe(404);
      expect((await response.json()).code).toBe(code);
    }
  });

  it("validates payment methods before calling the repository", async () => {
    const headers = {
      ...baseHeaders,
      Cookie: `access_token=${await accessToken(admin.email)}`,
    };
    const created = await request("/operations", headers, "POST", input);
    const id = (await created.json()).id;
    const response = await request(`/operations/${id}/pay`, headers, "POST", {
      method: "bitcoin",
    });
    expect(response.status).toBe(400);
    expect((await memoryOperations.getOperation(id))?.status).toBe(
      "in_progress",
    );
  });

  it.each(OPERATION_TYPES)(
    "exposes the quote workflow for %s to subadmins",
    async (type) => {
      const headers = {
        ...baseHeaders,
        Cookie: `access_token=${await accessToken(regularUser.email)}`,
      };
      const created = await request("/operations", headers, "POST", {
        ...input,
        type,
        createQuote: true,
        ...(type === "rental"
          ? {
              serviceStartAt: "2026-10-06T00:00:00Z",
              serviceEndAt: "2026-10-08T00:00:00Z",
            }
          : {}),
      });
      expect(created.status).toBe(201);
      const id = (await created.json()).id;
      const invalid = await request(
        `/operations/${id}/complete`,
        headers,
        "POST",
      );
      expect(invalid.status).toBe(409);
      expect((await invalid.json()).code).toBe("INVALID_OPERATION_TRANSITION");
      for (const [action, status] of [
        ["accept", "in_progress"],
        ["complete", "payment_pending"],
        ["pay", "paid"],
      ] as const) {
        const response = await request(
          `/operations/${id}/${action}`,
          headers,
          "POST",
          action === "pay" ? { method: "cash" } : undefined,
        );
        expect(response.status).toBe(200);
        expect((await response.json()).status).toBe(status);
      }
      const counts = await request("/operations/counts", headers);
      expect(counts.status).toBe(200);
      expect(await counts.json()).toEqual(emptyOperationCounts());
    },
  );

  it.each([
    ["PUT", "/operations/1", input],
    ["POST", "/operations/1/submit", undefined],
    ["POST", "/operations/1/start", undefined],
    ["POST", "/operations/1/invoice", undefined],
    ["GET", "/clients/42/documents", undefined],
    ["POST", "/clients/42/documents", input],
    ["GET", "/repairs/", undefined],
  ] as [string, string, unknown][])(
    "no longer exposes the legacy %s %s route",
    async (method, path, body) => {
      const headers = {
        ...baseHeaders,
        Cookie: `access_token=${await accessToken(admin.email)}`,
      };
      expect((await request(path, headers, method, body)).status).toBe(404);
      expect(memoryOperations.operations).toHaveLength(0);
    },
  );

  it("enforces the quote-to-payment workflow and creates invoice snapshots", async () => {
    const token = await accessToken(admin.email);
    const headers = { ...baseHeaders, Cookie: `access_token=${token}` };
    const invalidRental = await app.handle(
      new Request("http://localhost/operations", {
        method: "POST",
        headers,
        body: JSON.stringify({
          clientId: 42,
          type: "rental",
          date: "2026-10-05T12:00:00Z",
          lines: [],
        }),
      }),
    );
    expect(invalidRental.status).toBe(400);

    const created = await app.handle(
      new Request("http://localhost/operations", {
        method: "POST",
        headers,
        body: JSON.stringify({
          clientId: 42,
          type: "rental",
          createQuote: true,
          date: "2026-10-05T12:00:00Z",
          serviceStartAt: "2026-10-06T00:00:00Z",
          serviceEndAt: "2026-10-08T23:59:59Z",
          lines: [
            {
              description: "Location vélo",
              quantity: "2",
              unitPrice: "10.00",
              vatRate: "20.00",
              total: "24.00",
            },
          ],
        }),
      }),
    );
    expect(created.status).toBe(201);
    const createdOperation = await created.json();
    const id = createdOperation.id as number;
    expect(createdOperation.status).toBe("pending");
    expect(createdOperation.serviceStartAt).toBe(
      iso8601ToUtcTimestamp("2026-10-06T00:00:00Z"),
    );

    const completeBeforeAccept = await app.handle(
      new Request(`http://localhost/operations/${id}/complete`, {
        method: "POST",
        headers,
      }),
    );
    expect(completeBeforeAccept.status).toBe(409);

    for (const [action, expectedStatus] of [
      ["accept", "in_progress"],
      ["complete", "payment_pending"],
      ["pay", "paid"],
    ] as const) {
      const response = await app.handle(
        new Request(`http://localhost/operations/${id}/${action}`, {
          method: "POST",
          headers,
          ...(action === "pay"
            ? { body: JSON.stringify({ method: "bank_transfer" }) }
            : {}),
        }),
      );
      expect(response.status).toBe(200);
      const operation = await response.json();
      expect(operation.status).toBe(expectedStatus);
      if (action === "pay") {
        expect(operation).not.toHaveProperty("paymentStatus");
        expect(operation.paymentMethod).toBe("bank_transfer");
        expect(
          operation.snapshots.find(
            (snapshot: { kind: string }) => snapshot.kind === "invoice",
          )?.status,
        ).toBe("paid");
      }
    }

    const createdSecond = await app.handle(
      new Request("http://localhost/operations", {
        method: "POST",
        headers,
        body: JSON.stringify({
          clientId: 42,
          type: "repair",
          date: "2026-10-09T12:00:00Z",
          lines: [
            {
              description: "Révision",
              quantity: "1",
              unitPrice: "50.00",
              vatRate: "20.00",
              total: "60.00",
            },
          ],
        }),
      }),
    );
    const secondId = (await createdSecond.json()).id as number;
    for (const action of ["complete"] as const) {
      const response = await app.handle(
        new Request(`http://localhost/operations/${secondId}/${action}`, {
          method: "POST",
          headers,
        }),
      );
      expect(response.status).toBe(200);
    }
    const directPayment = await app.handle(
      new Request(`http://localhost/operations/${secondId}/pay`, {
        method: "POST",
        headers,
        body: JSON.stringify({ method: "cash" }),
      }),
    );
    expect(directPayment.status).toBe(200);
    const paidWithoutSeparateInvoice = await directPayment.json();
    expect(paidWithoutSeparateInvoice.status).toBe("paid");
    expect(
      paidWithoutSeparateInvoice.snapshots.some(
        (snapshot: { kind: string }) => snapshot.kind === "invoice",
      ),
    ).toBe(true);
  });
});
