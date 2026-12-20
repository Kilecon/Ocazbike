import { eq } from "drizzle-orm";
import { z } from "zod";
import type { DataProtector } from "../../../shared/crypto/DataProtector";
import type { AppDatabase } from "../../../shared/database/db";
import { storeInformation as storeInformationTable } from "../../../shared/database/schema/storeInformation";
import type { StoreInformationRepository } from "../application/ports";
import {
  EMPTY_STORE_INFORMATION,
  normalizeStoreInformation,
  type StoreInformation,
} from "../domain/storeInformation";

/** The shop details are a single row. */
const STORE_INFORMATION_ID = "ocazbike";

const storedInformation = z.object({
  name: z.string(),
  address: z.string(),
  phone: z.string(),
  // Absent from details stored before it existed.
  secondaryPhone: z.string().default(""),
  email: z.string(),
  siret: z.string(),
  apeCode: z.string(),
  vatNumber: z.string(),
  bankName: z.string(),
  iban: z.string(),
  bic: z.string(),
});

export class DrizzleStoreInformationRepository
  implements StoreInformationRepository
{
  constructor(
    private readonly database: AppDatabase,
    private readonly protector: DataProtector,
  ) {}

  async get(): Promise<StoreInformation> {
    const [row] = await this.database
      .select()
      .from(storeInformationTable)
      .where(eq(storeInformationTable.id, STORE_INFORMATION_ID))
      .limit(1);

    if (!row) return { ...EMPTY_STORE_INFORMATION };

    const fieldProtector = this.protector.createFieldProtector(
      Buffer.from(row.encryptionSalt, "base64url"),
    );
    const plaintext = fieldProtector.decrypt(row.encryptedPayload);
    if (plaintext === null) {
      throw new Error("Store information payload is unexpectedly empty");
    }

    const parsed = storedInformation.safeParse(JSON.parse(plaintext));
    if (!parsed.success) {
      throw new Error("Stored store information has an invalid shape");
    }
    return normalizeStoreInformation(parsed.data);
  }

  async update(information: StoreInformation): Promise<StoreInformation> {
    const normalized = normalizeStoreInformation(information);
    const row = this.encryptedRow(normalized);
    await this.database
      .insert(storeInformationTable)
      .values(row)
      .onConflictDoUpdate({
        target: storeInformationTable.id,
        set: {
          encryptedPayload: row.encryptedPayload,
          encryptionSalt: row.encryptionSalt,
          updatedAt: row.updatedAt,
        },
      });
    return normalized;
  }

  async initialize(information: StoreInformation): Promise<void> {
    await this.database
      .insert(storeInformationTable)
      .values(this.encryptedRow(normalizeStoreInformation(information)))
      .onConflictDoNothing({ target: storeInformationTable.id });
  }

  private encryptedRow(information: StoreInformation) {
    const salt = this.protector.createSalt();
    return {
      id: STORE_INFORMATION_ID,
      encryptedPayload: this.protector
        .createFieldProtector(salt)
        .encrypt(JSON.stringify(information)),
      encryptionSalt: salt.toString("base64url"),
      updatedAt: new Date().toISOString(),
    };
  }
}
