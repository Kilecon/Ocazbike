import { describe, expect, it } from "bun:test";
import { isClientSearchable } from "./search";

describe("isClientSearchable", () => {
  it("requires a word of three letters or digits, ignoring accents and punctuation", () => {
    expect(isClientSearchable("Zoé")).toBe(true);
    expect(isClientSearchable("Al Lin")).toBe(true);
    expect(isClientSearchable("j-p.")).toBe(false);
    expect(isClientSearchable("a-b-c")).toBe(true);
    expect(isClientSearchable("Jo Li")).toBe(false);
    expect(isClientSearchable("é")).toBe(false);
    expect(isClientSearchable("  ")).toBe(false);
  });
});
