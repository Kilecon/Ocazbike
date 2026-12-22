import { formatCents, lineTotalCents } from "@ocazbike/billing-documents";
import type { BillingLineInput } from "../api";
import type { BillingOperationListItemDTO } from "../types";

export interface OperationLineForm {
  id: number;
  description: string;
  quantity: string;
  unitPrice: string;
  vatRate: string;
  discount?: string;
}

const PERCENT = 10_000n;

function parseHundredths(value: string, signed: boolean): bigint | null {
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/u.exec(value);
  if (!match || (match[1] && !signed)) return null;
  const [, sign, whole = "", fraction = ""] = match;
  const magnitude = BigInt(whole + fraction.padEnd(2, "0"));
  return sign ? -magnitude : magnitude;
}

function roundedDivision(numerator: bigint, denominator: bigint): bigint {
  const negative = numerator < 0n;
  const absolute = negative ? -numerator : numerator;
  const rounded = (2n * absolute + denominator) / (2n * denominator);
  return negative ? -rounded : rounded;
}

export function excludingTaxPrice(
  includingTax: string,
  vatRate: string,
): string | null {
  const price = parseHundredths(includingTax, true);
  const rate = parseHundredths(vatRate, false);
  if (price === null || rate === null) return null;
  return formatCents(roundedDivision(price * PERCENT, PERCENT + rate));
}

export function normalizeUnitPrice(unitPrice: string): string {
  const price = parseHundredths(unitPrice, true);
  return price === null ? unitPrice : formatCents(price);
}

export function amountForLine(
  line: Pick<OperationLineForm, "quantity" | "unitPrice" | "vatRate">,
): string {
  const cents = lineTotalCents(line);
  return cents === null ? "" : formatCents(cents);
}

export function discountForLine(
  line: OperationLineForm,
  prefix: string,
): BillingLineInput | undefined {
  const amount = Number(line.discount);
  if (!Number.isFinite(amount) || amount <= 0) return undefined;
  const unitPrice = excludingTaxPrice((-amount).toFixed(2), line.vatRate);
  if (unitPrice === null) return undefined;
  const description = line.description
    .trim()
    .replace(/^\S+/, (word) =>
      word === word.toUpperCase() ? word : word.toLowerCase(),
    );
  const discountLine = {
    description: `${prefix} ${description}`.trimEnd(),
    quantity: "1",
    unitPrice,
    vatRate: line.vatRate,
    discount: "0",
  };
  const cents = lineTotalCents(discountLine);
  return { ...discountLine, total: cents === null ? "" : formatCents(cents) };
}

export function formatAmount(value: string): string {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? new Intl.NumberFormat("fr-FR", {
        style: "currency",
        currency: "EUR",
      }).format(amount)
    : value;
}

export function listDescriptions(
  lines: BillingOperationListItemDTO["lines"],
): string {
  return lines.map(({ description }) => `- ${description}`).join("\n");
}

export function summarizeLines(
  lines: BillingOperationListItemDTO["lines"],
): string {
  return lines
    .map(({ description, quantity }) => {
      const amount = Number(quantity);
      return `${Number.isFinite(amount) ? amount : quantity} ${description}`;
    })
    .join(", ");
}
