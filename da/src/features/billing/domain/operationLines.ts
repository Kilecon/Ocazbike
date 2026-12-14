import { formatCents, lineTotalCents } from "@ocazbike/billing-documents";
import { Money } from "../../../kernel/Money";
import { BillingOperationInputError } from "./errors";

/** A line as entered by the shop: the unit price excludes VAT. */
export type BillingLine = {
  description: string;
  quantity: string;
  unitPrice: string;
  vatRate: string;
  discount?: string;
  /** Ignored: the shop's system computes every total itself. */
  total?: string;
};

export type PricedLine = BillingLine & {
  discount: string;
  /** Total including VAT. */
  total: string;
};

/**
 * Prices a line: quantity × unit price excluding VAT × (1 + VAT rate), rounded
 * to the cent. A discount is a line with a negative unit price.
 */
export function priceLine(line: BillingLine): PricedLine {
  const total = lineTotalCents(line);
  if (total === null) {
    throw new BillingOperationInputError("Invalid billing amount");
  }
  if (Number(line.quantity) === 0 || Number(line.vatRate) > 100) {
    throw new BillingOperationInputError("Invalid billing or discount line");
  }
  return { ...line, discount: line.discount ?? "0", total: formatCents(total) };
}

/** Prices the lines an operation is billed for; discounts cannot exceed it. */
export function priceLines(lines: readonly BillingLine[]): {
  lines: PricedLine[];
  total: Money;
} {
  const priced = lines.map(priceLine);
  const total = Money.sum(priced.map((line) => Money.parse(line.total)));
  if (total.isNegative()) {
    throw new BillingOperationInputError(
      "Discounts cannot exceed the billing total",
    );
  }
  return { lines: priced, total };
}
