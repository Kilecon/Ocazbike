import { t } from "elysia";
import { FormatRegistry } from "elysia/type-system";
import { isValidPhoneNumber } from "../../kernel/phoneNumber";

FormatRegistry.Set("phone-number", isValidPhoneNumber);
FormatRegistry.Set(
  "optional-phone-number",
  (value) => !value.trim() || isValidPhoneNumber(value),
);

export const phoneSchema = t.String({
  maxLength: 40,
  format: "phone-number",
});
export const optionalPhoneSchema = t.String({
  maxLength: 40,
  format: "optional-phone-number",
});
