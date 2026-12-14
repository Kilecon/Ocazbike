import { desc, eq, inArray, sql } from "drizzle-orm";
import type {
  DataProtector,
  FieldProtector,
} from "../../../shared/crypto/DataProtector";
import type { DatabaseExecutor } from "../../../shared/database/db";
import {
  clientSearchTrigrams,
  clients,
} from "../../../shared/database/schema/clients";
import type { ClientRepository } from "../application/ports";
import type { ClientContact, ClientData, ClientRecord } from "../domain/client";
import { matchesClientSearch, searchableValues } from "../domain/clientSearch";
import { ClientSearchTooShortError } from "../domain/errors";
import {
  decryptClient,
  decryptClientIdentity,
  searchTokensForSearch,
  searchTokensForValues,
} from "./clientEncryption";

export class DrizzleClientRepository implements ClientRepository {
  constructor(
    private readonly database: DatabaseExecutor,
    private readonly protector: DataProtector,
  ) {}

  /** The same repository, reading and writing within `executor`. */
  within(executor: DatabaseExecutor): DrizzleClientRepository {
    return new DrizzleClientRepository(executor, this.protector);
  }

  create(data: ClientData, actorUserId: number): Promise<ClientRecord> {
    const salt = this.protector.createSalt();
    const fieldProtector = this.protector.createFieldProtector(salt);
    const timestampMs = Date.now();

    return Promise.resolve(
      this.database.transaction((transaction) => {
        const [row] = transaction
          .insert(clients)
          .values({
            ...this.encrypt(data, fieldProtector),
            encryptionSalt: salt.toString("base64url"),
            modifiedByUserId: actorUserId,
            lastModificationMs: timestampMs,
            createdAtMs: timestampMs,
          })
          .returning()
          .all();
        this.replaceSearchIndex(transaction, row.id, data, false);
        return this.toClientRecord(row, fieldProtector);
      }),
    );
  }

  update(
    id: number,
    data: ClientData,
    actorUserId: number,
  ): Promise<ClientRecord | null> {
    return Promise.resolve(
      this.database.transaction((transaction) => {
        const existing = transaction
          .select()
          .from(clients)
          .where(eq(clients.id, id))
          .get();
        if (!existing) return null;

        const salt = Buffer.from(existing.encryptionSalt, "base64url");
        const fieldProtector = this.protector.createFieldProtector(salt);
        decryptClient(this.protector, existing, fieldProtector);
        const timestampMs = Math.max(
          Date.now(),
          existing.lastModificationMs + 1,
        );
        const [row] = transaction
          .update(clients)
          .set({
            ...this.encrypt(data, fieldProtector),
            modifiedByUserId: actorUserId,
            lastModificationMs: timestampMs,
          })
          .where(eq(clients.id, id))
          .returning()
          .all();

        this.replaceSearchIndex(transaction, id, data);
        return this.toClientRecord(row, fieldProtector);
      }),
    );
  }

  getById(id: number): Promise<ClientRecord | null> {
    const row = this.database
      .select()
      .from(clients)
      .where(eq(clients.id, id))
      .get();
    return Promise.resolve(row ? this.toClientRecord(row) : null);
  }

  getContact(id: number): ClientContact | null {
    const row = this.database
      .select()
      .from(clients)
      .where(eq(clients.id, id))
      .get();
    if (!row) return null;
    const client = decryptClient(this.protector, row);
    return {
      id: client.id,
      firstname: client.firstname,
      lastname: client.lastname,
      email: client.email,
      phonenumber: client.phonenumber,
      address: client.address,
      addressComplement: client.addressComplement,
      isProfessional: client.isProfessional,
      companyName: client.companyName,
      siret: client.siret,
    };
  }

  getIdentities(
    ids: readonly number[],
  ): Map<number, Pick<ClientContact, "firstname" | "lastname" | "email">> {
    if (ids.length === 0) return new Map();
    const rows = this.database
      .select({
        id: clients.id,
        firstname: clients.firstname,
        lastname: clients.lastname,
        email: clients.email,
        encryptionSalt: clients.encryptionSalt,
      })
      .from(clients)
      .where(inArray(clients.id, [...ids]))
      .all();
    return new Map(
      rows.map((row) => [row.id, decryptClientIdentity(this.protector, row)]),
    );
  }

  listPage(input: { page: number; limit: number; search?: string }): Promise<{
    clients: ClientRecord[];
    page: number;
    limit: number;
    total: number;
  }> {
    if (input.search) {
      return this.findMatchingClients(input.search).then((clients) =>
        this.buildPage(clients, input),
      );
    }
    const [{ total }] = this.database
      .select({ total: sql<number>`count(*)` })
      .from(clients)
      .all();
    const rows = this.database
      .select()
      .from(clients)
      .orderBy(desc(clients.lastModificationMs), desc(clients.id))
      .limit(input.limit)
      .offset((input.page - 1) * input.limit)
      .all();
    return Promise.resolve(
      this.buildPage(
        rows.map((row) => this.toClientRecord(row)),
        input,
        total,
        true,
      ),
    );
  }

  /**
   * Clients whose details contain `search`. Its words of three characters or
   * more narrow the candidates through the index, so at least one is
   * required: no search ever decrypts the whole client base.
   */
  findMatchingClients(search: string): Promise<ClientRecord[]> {
    const searchTerms = searchTokensForSearch(this.protector, search);
    if (searchTerms.length === 0) {
      return Promise.reject(new ClientSearchTooShortError());
    }
    const matchingIds = this.database
      .select({ clientId: clientSearchTrigrams.clientId })
      .from(clientSearchTrigrams)
      .where(inArray(clientSearchTrigrams.trigram, searchTerms))
      .groupBy(clientSearchTrigrams.clientId)
      .having(sql`count(*) = ${searchTerms.length}`);
    const candidates = this.database
      .select()
      .from(clients)
      .where(inArray(clients.id, matchingIds))
      .all();
    return Promise.resolve(
      candidates
        .map((row) => this.toClientRecord(row))
        .filter((client) => matchesClientSearch(client, search)),
    );
  }

  private buildPage(
    decryptedRows: ClientRecord[],
    input: {
      page: number;
      limit: number;
    },
    total = decryptedRows.length,
    rowsArePage = false,
  ) {
    const pageRows = rowsArePage
      ? decryptedRows
      : decryptedRows
          .toSorted(
            (left, right) =>
              right.lastModificationMs - left.lastModificationMs ||
              right.id - left.id,
          )
          .slice((input.page - 1) * input.limit, input.page * input.limit);

    return {
      clients: pageRows,
      page: input.page,
      limit: input.limit,
      total,
    };
  }

  private toClientRecord(
    row: typeof clients.$inferSelect,
    fieldProtector?: FieldProtector,
  ): ClientRecord {
    return {
      ...decryptClient(this.protector, row, fieldProtector),
      modifiedByUserId: row.modifiedByUserId,
      lastModificationMs: row.lastModificationMs,
      createdAtMs: row.createdAtMs,
    };
  }

  private encrypt(data: ClientData, fieldProtector: FieldProtector) {
    return {
      firstname: fieldProtector.encrypt(data.firstname),
      lastname: fieldProtector.encrypt(data.lastname),
      email: fieldProtector.encrypt(data.email),
      phonenumber: fieldProtector.encrypt(data.phonenumber),
      address: fieldProtector.encrypt(data.address),
      addressComplement: fieldProtector.encrypt(data.addressComplement),
      identityCardNumber: fieldProtector.encrypt(data.identityCardNumber),
      privatenote: fieldProtector.encrypt(data.privatenote),
      isProfessional: data.isProfessional,
      siret: fieldProtector.encrypt(data.siret),
      companyName: fieldProtector.encrypt(data.companyName),
    };
  }

  private replaceSearchIndex(
    transaction: Parameters<Parameters<typeof this.database.transaction>[0]>[0],
    clientId: number,
    data: ClientData,
    replaceExisting = true,
  ) {
    if (replaceExisting) {
      transaction
        .delete(clientSearchTrigrams)
        .where(eq(clientSearchTrigrams.clientId, clientId))
        .run();
    }

    const searchTerms = searchTokensForValues(
      this.protector,
      searchableValues(data),
    );
    if (searchTerms.length === 0) return;

    transaction
      .insert(clientSearchTrigrams)
      .values(
        searchTerms.map((trigram) => ({
          clientId,
          trigram,
        })),
      )
      .run();
  }
}
