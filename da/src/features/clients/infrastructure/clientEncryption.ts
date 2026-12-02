import type {
  DataProtector,
  FieldProtector,
} from "../../../shared/crypto/DataProtector";
import type { ClientData } from "../domain/client";
import { normalizeClientSearch } from "../domain/clientSearch";

export interface ClientEncryptionRow extends ClientData {
  id: number;
  encryptionSalt: string;
}

/**
 * Trigrams only: indexing shorter n-grams would expose letter frequencies to
 * anyone holding the database without the key.
 */
export function clientSearchTrigrams(value: string): string[] {
  const characters = [...normalizeClientSearch(value)];
  const trigrams = new Set<string>();

  for (let start = 0; start <= characters.length - 3; start += 1) {
    trigrams.add(characters.slice(start, start + 3).join(""));
  }

  return [...trigrams];
}

export function searchTokensForValues(
  protector: DataProtector,
  values: readonly string[],
): string[] {
  const trigrams = new Set(values.flatMap(clientSearchTrigrams));
  return [...trigrams].map((trigram) => protector.searchToken(trigram));
}

/**
 * Tokens narrowing a search down to candidates. Words shorter than three
 * characters give none: they are only matched once candidates are decrypted.
 */
export function searchTokensForSearch(
  protector: DataProtector,
  value: string,
): string[] {
  const trigrams = value.split(/\s+/u).flatMap(clientSearchTrigrams);
  return [...new Set(trigrams)].map((trigram) =>
    protector.searchToken(trigram),
  );
}

export function decryptClient(
  protector: DataProtector,
  row: ClientEncryptionRow,
  fieldProtector?: FieldProtector,
): ClientData & { id: number } {
  const cipher =
    fieldProtector ??
    protector.createFieldProtector(
      Buffer.from(row.encryptionSalt, "base64url"),
    );

  return {
    id: row.id,
    firstname: decryptRequired(row.firstname, cipher),
    lastname: decryptRequired(row.lastname, cipher),
    email: decryptRequired(row.email, cipher),
    phonenumber: decryptRequired(row.phonenumber, cipher),
    address: cipher.decrypt(row.address),
    addressComplement: cipher.decrypt(row.addressComplement),
    identityCardNumber: cipher.decrypt(row.identityCardNumber),
    privatenote: cipher.decrypt(row.privatenote),
    isProfessional: row.isProfessional,
    siret: cipher.decrypt(row.siret),
    companyName: cipher.decrypt(row.companyName),
  };
}

export function decryptClientIdentity(
  protector: DataProtector,
  row: Pick<
    ClientEncryptionRow,
    "id" | "encryptionSalt" | "firstname" | "lastname" | "email"
  >,
): Pick<ClientData, "firstname" | "lastname" | "email"> {
  const cipher = protector.createFieldProtector(
    Buffer.from(row.encryptionSalt, "base64url"),
  );
  return {
    firstname: decryptRequired(row.firstname, cipher),
    lastname: decryptRequired(row.lastname, cipher),
    email: decryptRequired(row.email, cipher),
  };
}

function decryptRequired(value: string, fieldProtector: FieldProtector) {
  const decrypted = fieldProtector.decrypt(value);
  if (decrypted === null) {
    throw new Error("A required client field is stored as null");
  }
  return decrypted;
}
