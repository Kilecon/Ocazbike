/**
 * Whether the API accepts `search`: it needs a word of at least three letters
 * or digits, ignoring accents and punctuation, to narrow it through its index.
 */
export function isClientSearchable(search: string): boolean {
  return search.split(/\s+/u).some(
    (word) =>
      [
        ...word
          .normalize("NFKD")
          .replace(/\p{M}/gu, "")
          .replace(/[^\p{L}\p{N}]/gu, ""),
      ].length >= 3,
  );
}
