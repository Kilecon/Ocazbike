import {
  type DocumentIssuer,
  EMPTY_STORE_INFORMATION,
} from "@ocazbike/billing-documents";
import { formatPhoneNumber } from "../../../kernel/phoneNumber";

export { EMPTY_STORE_INFORMATION } from "@ocazbike/billing-documents";
export type StoreInformation = DocumentIssuer;

export function normalizeStoreInformation(
  information: StoreInformation,
): StoreInformation {
  return {
    name: information.name.trim(),
    address: information.address.trim(),
    phone: formatPhoneNumber(information.phone),
    secondaryPhone: formatPhoneNumber(information.secondaryPhone),
    email: information.email.trim(),
    siret: information.siret.trim(),
    apeCode: information.apeCode.trim(),
    vatNumber: information.vatNumber.trim(),
    bankName: information.bankName.trim(),
    iban: information.iban.trim(),
    bic: information.bic.trim(),
  };
}
