import { InvalidClientError } from "./errors";

interface ClientFieldsInput {
  firstname: string;
  lastname: string;
  email?: string | null;
  phonenumber?: string | null;
  address?: string | null;
  addressComplement?: string | null;
  identityCardNumber?: string | null;
  privatenote?: string;
}

/** A client as entered by the shop, before normalization. */
export type CreateClientInput = ClientFieldsInput &
  (
    | {
        isProfessional?: false;
        siret?: null;
        companyName?: null;
      }
    | {
        isProfessional: true;
        siret?: string | null;
        companyName?: string | null;
      }
  );

/** A normalized client, as stored. Missing contact details are empty strings. */
export interface ClientData {
  firstname: string;
  lastname: string;
  email: string;
  phonenumber: string;
  address: string | null;
  addressComplement: string | null;
  identityCardNumber: string | null;
  privatenote: string | null;
  isProfessional: boolean;
  siret: string | null;
  companyName: string | null;
}

export interface ClientRecord extends ClientData {
  id: number;
  modifiedByUserId: number | null;
  lastModificationMs: number;
  createdAtMs: number;
}

/** What other features may read about a client. */
export interface ClientContact {
  id: number;
  firstname: string;
  lastname: string;
  email: string;
  phonenumber: string;
  address: string | null;
  addressComplement: string | null;
  isProfessional: boolean;
  companyName: string | null;
  siret: string | null;
}

/** A SIRET has 14 digits; spaces entered for readability are removed. */
function normalizeSiret(value: string | null | undefined): string | null {
  const siret = value?.replace(/\s/gu, "") ?? "";
  if (!siret) return null;
  if (!/^\d{14}$/u.test(siret)) {
    throw new InvalidClientError("A SIRET has 14 digits");
  }
  return siret;
}

/**
 * Applies the rules every client must follow, whatever the entry point:
 * a name, a way to be reached, and company details for professionals only.
 */
export function normalizeClient(input: CreateClientInput): ClientData {
  if (!input.firstname.trim() || !input.lastname.trim()) {
    throw new InvalidClientError("A client needs a first and last name");
  }
  const email = input.email?.trim() ?? "";
  const phonenumber = input.phonenumber?.trim() ?? "";
  if (!email && !phonenumber) {
    throw new InvalidClientError("A client needs an email or a phone number");
  }
  const professional = input.isProfessional === true;
  if (!professional && (input.siret || input.companyName)) {
    throw new InvalidClientError(
      "Only professional clients have a SIRET or a company name",
    );
  }
  return {
    firstname: input.firstname.trim(),
    lastname: input.lastname.trim(),
    email,
    phonenumber,
    address: input.address ?? null,
    addressComplement: input.addressComplement?.trim() || null,
    identityCardNumber: input.identityCardNumber?.trim() || null,
    privatenote: input.privatenote ?? null,
    isProfessional: professional,
    siret: professional ? normalizeSiret(input.siret) : null,
    companyName: professional ? input.companyName?.trim() || null : null,
  };
}
