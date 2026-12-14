import {
  type DocumentEmailLog,
  type DocumentEmailSentAt,
  EMAIL_RESERVATION_TIMEOUT_MS,
} from "../../application/ports";
import type { DocumentKind } from "../../domain/vocabulary";

interface Entry {
  operationId: number;
  kind: DocumentKind;
  sentAtMs: number;
  status: "sending" | "sent";
}

export class InMemoryDocumentEmailLog implements DocumentEmailLog {
  private readonly entries = new Map<string, Entry>();

  async reserve(
    operationId: number,
    kind: DocumentKind,
    day: string,
    sentAtMs: number,
  ): Promise<boolean> {
    const key = `${operationId}:${kind}:${day}`;
    const existing = this.entries.get(key);
    if (
      existing &&
      (existing.status === "sent" ||
        existing.sentAtMs >= sentAtMs - EMAIL_RESERVATION_TIMEOUT_MS)
    ) {
      return false;
    }
    this.entries.set(key, {
      operationId,
      kind,
      sentAtMs,
      status: "sending",
    });
    return true;
  }

  async confirm(
    operationId: number,
    kind: DocumentKind,
    day: string,
  ): Promise<void> {
    const entry = this.entries.get(`${operationId}:${kind}:${day}`);
    if (entry) entry.status = "sent";
  }

  async release(
    operationId: number,
    kind: DocumentKind,
    day: string,
  ): Promise<void> {
    const key = `${operationId}:${kind}:${day}`;
    if (this.entries.get(key)?.status === "sending") this.entries.delete(key);
  }

  async lastSentAt(
    operationIds: number[],
  ): Promise<Map<number, DocumentEmailSentAt>> {
    const result = new Map<number, DocumentEmailSentAt>();
    for (const entry of this.entries.values()) {
      if (entry.status !== "sent") continue;
      if (!operationIds.includes(entry.operationId)) continue;
      const sentAt = result.get(entry.operationId) ?? {};
      sentAt[entry.kind] = Math.max(sentAt[entry.kind] ?? 0, entry.sentAtMs);
      result.set(entry.operationId, sentAt);
    }
    return result;
  }
}
