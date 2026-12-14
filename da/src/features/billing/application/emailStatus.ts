import type { DocumentKind } from "../domain/vocabulary";
import type { DocumentEmailLog } from "./ports";

export type EmailStatusReader = Pick<DocumentEmailLog, "lastSentAt">;

/** Adds the last email date (or null) to each snapshot of the operations. */
export async function withEmailStatus<
  T extends { id: number; snapshots: { kind: DocumentKind }[] },
>(
  log: EmailStatusReader,
  operations: T[],
): Promise<
  (Omit<T, "snapshots"> & {
    snapshots: (T["snapshots"][number] & { emailSentAt: number | null })[];
  })[]
> {
  const sentAt = await log.lastSentAt(operations.map(({ id }) => id));
  return operations.map((operation) => ({
    ...operation,
    snapshots: operation.snapshots.map((snapshot) => ({
      ...snapshot,
      emailSentAt: sentAt.get(operation.id)?.[snapshot.kind] ?? null,
    })),
  }));
}
