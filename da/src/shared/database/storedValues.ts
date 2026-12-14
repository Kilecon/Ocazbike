/**
 * Reads a value stored as text, refusing anything outside `values`: adapters
 * hand the application checked values, never casts.
 */
export function storedValue<T extends string>(
  values: readonly T[],
  value: string,
  column: string,
): T {
  const stored = values.find((candidate) => candidate === value);
  if (stored === undefined) {
    throw new Error(`Invalid stored ${column}: ${value}`);
  }
  return stored;
}
