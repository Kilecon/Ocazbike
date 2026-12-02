import { isValidPhoneNumber } from "../../../kernel/phoneNumber";
import { isValidEmail } from "../../../shared/validation/email";
import {
  normalizeStoreInformation,
  type StoreInformation,
} from "../domain/storeInformation";
import type { StoreInformationRepository } from "./ports";

const FIELD_MAX_LENGTHS = [
  ["name", 120],
  ["address", 500],
  ["phone", 40],
  ["secondaryPhone", 40],
  ["email", 254],
  ["siret", 32],
  ["apeCode", 20],
  ["vatNumber", 32],
  ["bankName", 120],
  ["iban", 64],
  ["bic", 32],
] as const satisfies readonly (readonly [keyof StoreInformation, number])[];

/**
 * Fills the shop details from STORE_INFORMATION_INITIAL_DATA on first start.
 * Details already stored, possibly edited since, are never overwritten.
 */
export async function seedInitialStoreInformation(
  repository: StoreInformationRepository,
  payload: string | undefined,
): Promise<void> {
  if (!payload?.trim()) return;
  await repository.initialize(parseInitialStoreInformation(payload));
}

function parseInitialStoreInformation(payload: string): StoreInformation {
  let value: unknown;
  try {
    value = JSON.parse(payload);
  } catch {
    throw new Error("STORE_INFORMATION_INITIAL_DATA must be valid JSON");
  }

  if (!isRecord(value)) {
    throw new Error("STORE_INFORMATION_INITIAL_DATA must be a JSON object");
  }

  const information = {
    name: readString(value, "name"),
    address: readString(value, "address"),
    phone: readString(value, "phone"),
    secondaryPhone:
      value.secondaryPhone === undefined
        ? ""
        : readString(value, "secondaryPhone"),
    email: readString(value, "email"),
    siret: readString(value, "siret"),
    apeCode: readString(value, "apeCode"),
    vatNumber: readString(value, "vatNumber"),
    bankName: readString(value, "bankName"),
    iban: readString(value, "iban"),
    bic: readString(value, "bic"),
  };
  const normalized = normalizeStoreInformation({
    name: emptyIfDash(information.name),
    address: emptyIfDash(information.address),
    phone: emptyIfDash(information.phone),
    secondaryPhone: emptyIfDash(information.secondaryPhone),
    email: emptyIfDash(information.email),
    siret: emptyIfDash(information.siret),
    apeCode: emptyIfDash(information.apeCode),
    vatNumber: emptyIfDash(information.vatNumber),
    bankName: emptyIfDash(information.bankName),
    iban: emptyIfDash(information.iban),
    bic: emptyIfDash(information.bic),
  });

  for (const [field, maxLength] of FIELD_MAX_LENGTHS) {
    if (normalized[field].length > maxLength) {
      throw new Error(
        `STORE_INFORMATION_INITIAL_DATA field "${field}" exceeds ${maxLength} characters`,
      );
    }
  }

  if (normalized.email && !isValidEmail(normalized.email)) {
    throw new Error(
      'STORE_INFORMATION_INITIAL_DATA field "email" must be a valid email address',
    );
  }

  for (const field of ["phone", "secondaryPhone"] as const) {
    if (normalized[field] && !isValidPhoneNumber(normalized[field])) {
      throw new Error(
        `STORE_INFORMATION_INITIAL_DATA field "${field}" must be a valid phone number`,
      );
    }
  }

  return normalized;
}

function emptyIfDash(value: string): string {
  return value === "-" ? "" : value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(value: Record<string, unknown>, key: string): string {
  const field = value[key];
  if (typeof field !== "string") {
    throw new TypeError(
      `STORE_INFORMATION_INITIAL_DATA field "${key}" must be a string`,
    );
  }
  return field;
}
