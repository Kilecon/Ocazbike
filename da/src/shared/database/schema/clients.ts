import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { users } from "./auth";

export const clients = sqliteTable(
  "clients",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    firstname: text("firstname").notNull(),
    lastname: text("lastname").notNull(),
    email: text("email").notNull(),
    phonenumber: text("phone_number").notNull(),
    address: text("address"),
    addressComplement: text("address_complement"),
    identityCardNumber: text("identity_card_number"),
    privatenote: text("private_note"),
    isProfessional: integer("is_professional", { mode: "boolean" })
      .notNull()
      .default(false),
    siret: text("siret"),
    companyName: text("company_name"),
    encryptionSalt: text("encryption_salt").notNull(),
    modifiedByUserId: integer("modified_by_user_id").references(
      () => users.id,
      {
        onDelete: "set null",
      },
    ),
    lastModificationMs: integer("last_modification_ms")
      .notNull()
      .default(sql`(cast((julianday('now') - 2440587.5)*86400000 as integer))`),
    createdAtMs: integer("created_at_ms")
      .notNull()
      .default(sql`(cast((julianday('now') - 2440587.5)*86400000 as integer))`),
  },
  (table) => [
    uniqueIndex("clients_encryption_salt_unique").on(table.encryptionSalt),
    index("clients_last_modification_ms_idx").on(table.lastModificationMs),
  ],
);

export const clientSearchTrigrams = sqliteTable(
  "client_search_trigrams",
  {
    clientId: integer("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),

    trigram: text("trigram").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.clientId, table.trigram] }),
    index("client_search_trigrams_trigram_idx").on(table.trigram),
  ],
);
