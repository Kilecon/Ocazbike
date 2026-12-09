/** Amounts of a line as entered by the shop: the unit price excludes VAT. */
export interface LineAmounts {
  /** Up to 3 decimals, such as "1.5". */
  quantity: string;
  /** Euros excluding VAT, up to 2 decimals; negative for a discount. */
  unitPrice: string;
  /** Percentage, up to 2 decimals, such as "5.5". */
  vatRate: string;
}

const QUANTITY_SCALE = 1000n;
const PERCENT = 10_000n;

function scaled(value: string, places: number, signed = false): bigint | null {
  const match = new RegExp(
    String.raw`^(${signed ? "-?" : ""})(\d+)(?:\.(\d{1,${places}}))?$`,
    "u",
  ).exec(value);
  if (!match) return null;
  const [, sign, whole, fraction = ""] = match;
  const magnitude = BigInt(whole + fraction.padEnd(places, "0"));
  return sign ? -magnitude : magnitude;
}

/** Rounds numerator / denominator to the nearest integer, halves away from zero. */
function roundedDivision(numerator: bigint, denominator: bigint): bigint {
  const negative = numerator < 0n;
  const absolute = negative ? -numerator : numerator;
  const rounded = (2n * absolute + denominator) / (2n * denominator);
  return negative ? -rounded : rounded;
}

/**
 * Total including VAT of a line, in cents: quantity × unit price × (1 + VAT
 * rate), rounded to the cent. Null when an amount is malformed. Exact: no
 * floating-point arithmetic is involved.
 */
export function lineTotalCents(line: LineAmounts): bigint | null {
  const quantity = scaled(line.quantity, 3);
  const unitPriceCents = scaled(line.unitPrice, 2, true);
  const vatRate = scaled(line.vatRate, 2);
  if (quantity === null || unitPriceCents === null || vatRate === null) {
    return null;
  }
  return roundedDivision(
    quantity * unitPriceCents * (PERCENT + vatRate),
    QUANTITY_SCALE * PERCENT,
  );
}

/** Parses an amount such as "-3.5" into cents; null when malformed. */
export function parseCents(value: string): bigint | null {
  return scaled(value, 2, true);
}

/** Two-decimal representation of cents, such as "-3.50". */
export function formatCents(cents: bigint): string {
  const sign = cents < 0n ? "-" : "";
  const absolute = cents < 0n ? -cents : cents;
  return `${sign}${absolute / 100n}.${String(absolute % 100n).padStart(2, "0")}`;
}
