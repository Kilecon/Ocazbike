import { formatPhoneNumber } from "../../../kernel/phoneNumber";

export interface StoreInformation {
  name: string;
  address: string;
  phone: string;
  secondaryPhone: string;
  email: string;
  siret: string;
  apeCode: string;
  vatNumber: string;
  bankName: string;
  iban: string;
  bic: string;
}

export const EMPTY_STORE_INFORMATION: StoreInformation = {
  name: "",
  address: "",
  phone: "",
  secondaryPhone: "",
  email: "",
  siret: "",
  apeCode: "",
  vatNumber: "",
  bankName: "",
  iban: "",
  bic: "",
};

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
