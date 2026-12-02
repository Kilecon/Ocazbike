import { describe, expect, it } from "bun:test";
import { type CreateClientInput, normalizeClient } from "../../domain/client";
import { InvalidClientError } from "../../domain/errors";

describe("normalizeClient", () => {
  it("trims contact details and fills missing ones", () => {
    expect(
      normalizeClient({
        firstname: " Ada ",
        lastname: " Lovelace ",
        email: " ada@example.com ",
        addressComplement: "  ",
        identityCardNumber: " ID-1 ",
        isProfessional: true,
        siret: " 907 689 046 00015 ",
        companyName: "",
      }),
    ).toEqual({
      firstname: "Ada",
      lastname: "Lovelace",
      email: "ada@example.com",
      phonenumber: "",
      address: null,
      addressComplement: null,
      identityCardNumber: "ID-1",
      privatenote: null,
      isProfessional: true,
      siret: "90768904600015",
      companyName: null,
    });
  });

  it.each([
    ["a blank name", { firstname: " ", lastname: "Lovelace", email: "a@b.c" }],
    [
      "no way to reach the client",
      { firstname: "Ada", lastname: "Lovelace", email: " ", phonenumber: null },
    ],
    [
      "company details on an individual",
      { firstname: "Ada", lastname: "Lovelace", email: "a@b.c", siret: "123" },
    ],
    [
      "a SIRET without 14 digits",
      {
        firstname: "Ada",
        lastname: "Lovelace",
        email: "a@b.c",
        isProfessional: true,
        siret: "9076890460001",
      },
    ],
  ])("refuses %s", (_case, input) => {
    expect(() => normalizeClient(input as CreateClientInput)).toThrow(
      InvalidClientError,
    );
  });
});
