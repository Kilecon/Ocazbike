import { describe, expect, it } from "bun:test";
import { formatCents, lineTotalCents } from "./pricing";

describe("line pricing", () => {
  it.each([
    [{ quantity: "3", unitPrice: "1.05", vatRate: "20" }, "3.78"],
    // 1.5 × 0.67 = 1.005: floating point would round it down to 1.00.
    [{ quantity: "1.5", unitPrice: "0.67", vatRate: "0" }, "1.01"],
    [{ quantity: "1.5", unitPrice: "-0.67", vatRate: "0" }, "-1.01"],
    [{ quantity: "0.001", unitPrice: "0.01", vatRate: "5.5" }, "0.00"],
  ])("prices %p at %s", (line, total) => {
    const cents = lineTotalCents(line);
    expect(cents === null ? null : formatCents(cents)).toBe(total);
  });

  it.each([
    { quantity: "", unitPrice: "1", vatRate: "20" },
    { quantity: "-1", unitPrice: "1", vatRate: "20" },
    { quantity: "1", unitPrice: "1.001", vatRate: "20" },
    { quantity: "1", unitPrice: "1", vatRate: "-5" },
  ])("refuses malformed amounts %p", (line) => {
    expect(lineTotalCents(line)).toBeNull();
  });
});
