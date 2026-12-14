import { z } from "zod";
import type { DocumentContent } from "../domain/documents";

const documentContentSchema = z.looseObject({
  documentNumber: z.string(),
  documentKind: z.enum(["quote", "invoice"]),
  lines: z.array(z.looseObject({ total: z.string() })),
});

/** Checks the decrypted content of an issued document before using it. */
export function parseDocumentContent(plaintext: string): DocumentContent {
  const parsed = documentContentSchema.safeParse(JSON.parse(plaintext));
  if (!parsed.success) {
    throw new Error("Stored billing snapshot has an invalid shape");
  }
  return parsed.data;
}
