import type { ClientData } from "./client";

/** Details a client can be found by. */
const SEARCHABLE_FIELDS = [
  "firstname",
  "lastname",
  "email",
  "phonenumber",
  "addressComplement",
  "companyName",
] as const;

/** Searches ignore case, accents, spaces and punctuation. */
export function normalizeClientSearch(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

export function searchableValues(data: ClientData): string[] {
  return SEARCHABLE_FIELDS.map((field) => data[field] ?? "");
}

/**
 * Whether a client matches `search`: one of their searchable details contains
 * it, or their full name in either order when it holds several words.
 */
export function matchesClientSearch(
  client: ClientData,
  search: string,
): boolean {
  const normalizedSearch = normalizeClientSearch(search);
  if (!normalizedSearch) return false;
  const values = searchableValues(client);
  if (/\s/u.test(search.trim())) {
    values.push(
      `${client.firstname} ${client.lastname}`,
      `${client.lastname} ${client.firstname}`,
    );
  }
  return values.some((value) =>
    normalizeClientSearch(value).includes(normalizedSearch),
  );
}
