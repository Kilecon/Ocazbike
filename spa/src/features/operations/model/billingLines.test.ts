import { describe, expect, it } from "bun:test";
import {
  amountForLine,
  discountForLine,
  excludingTaxPrice,
  listDescriptions,
  summarizeLines,
} from "./billingLines";

const line = {
  id: 1,
  description: "Étrier Avant",
  quantity: "2",
  unitPrice: "31.65",
  vatRate: "5.5",
};

describe("billing line calculations", () => {
  it("computes the amount including VAT, or nothing for invalid input", () => {
    expect(amountForLine(line)).toBe("66.78");
    expect(
      amountForLine({ quantity: "2", unitPrice: "50", vatRate: "20" }),
    ).toBe("120.00");
    expect(amountForLine({ ...line, unitPrice: "abc" })).toBe("");
    // 1.5 × 0.67 = 1.005: rounded like the API, not down by floating point.
    expect(
      amountForLine({ quantity: "1.5", unitPrice: "0.67", vatRate: "0" }),
    ).toBe("1.01");
  });

  it("converts a discount including VAT into the price excluding VAT stored by the API", () => {
    expect(excludingTaxPrice("60", "20")).toBe("50.00");
    expect(excludingTaxPrice("9.99", "20")).toBe("8.33");
    expect(excludingTaxPrice("-12", "20")).toBe("-10.00");
    expect(excludingTaxPrice("abc", "20")).toBeNull();
    expect(excludingTaxPrice("10", "")).toBeNull();
  });

  it("derives a negative discount line only for a positive discount", () => {
    expect(discountForLine({ ...line, discount: "10.55" }, "Remise")).toEqual({
      description: "Remise étrier Avant",
      quantity: "1",
      unitPrice: "-10.00",
      vatRate: "5.5",
      discount: "0",
      total: "-10.55",
    });
    expect(
      discountForLine({ ...line, discount: "0" }, "Remise"),
    ).toBeUndefined();
    expect(
      discountForLine({ ...line, description: "VTT", discount: "5" }, "Remise")
        ?.description,
    ).toBe("Remise VTT");
  });

  it("lists billing lines as quantity and description", () => {
    expect(
      summarizeLines([
        { description: "Pneu", quantity: "2.000" },
        { description: "Main d'œuvre", quantity: "1.5" },
      ]),
    ).toBe("2 Pneu, 1.5 Main d'œuvre");
    expect(summarizeLines([])).toBe("");
  });

  it("lists one dashed description per line for tooltips", () => {
    expect(
      listDescriptions([
        { description: "Pneu", quantity: "2.000" },
        { description: "Main d'œuvre", quantity: "1.5" },
      ]),
    ).toBe("- Pneu\n- Main d'œuvre");
    expect(listDescriptions([])).toBe("");
  });
});
