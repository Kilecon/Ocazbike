import { parsePhoneNumberFromString } from "libphonenumber-js/max";

/** Phone numbers of the shop and its clients; French when no country code is given. */
function parse(value: string) {
  return parsePhoneNumberFromString(value, {
    defaultCountry: "FR",
    extract: false,
  });
}

export function isValidPhoneNumber(value: string): boolean {
  return parse(value.trim())?.isValid() ?? false;
}

export function formatPhoneNumber(value: string): string {
  const trimmed = value.trim();
  const phone = parse(trimmed);
  if (!phone?.isValid()) return trimmed;
  return phone.country === "FR" && !/^(?:\+|00)/.test(trimmed)
    ? phone.formatNational()
    : phone.formatInternational();
}
