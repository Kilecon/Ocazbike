import { readFileSync } from "node:fs";
import {
  type DocumentIssuer,
  documentDataFromSnapshot,
  documentLogo,
  formatDocumentDate,
  ocazbikeLogo,
  renderDocumentTemplateFromData,
} from "@ocazbike/billing-documents";
import type { HtmlToPdfRenderer } from "../application/ports";
import type { DocumentSnapshot } from "../application/views";

const logo = readFileSync(ocazbikeLogo).toString("base64");
const embeddedLogo = documentLogo.replace(
  /src="[^"]*"/,
  `src="data:image/png;base64,${logo}"`,
);

export { formatDocumentAmount as formatPdfAmount } from "@ocazbike/billing-documents";
export function formatPdfDate(value: unknown): string {
  if (
    value !== null &&
    value !== undefined &&
    typeof value !== "number" &&
    typeof value !== "string"
  ) {
    throw new TypeError("Invalid billing document date");
  }
  return formatDocumentDate(value);
}

export function renderBillingDocumentHtml(
  snapshot: DocumentSnapshot,
  issuer: DocumentIssuer,
): string {
  const data = documentDataFromSnapshot(snapshot, issuer);
  return renderDocumentTemplateFromData(
    snapshot.kind,
    data.client.isProfessional ? "pro" : "client",
    data,
  ).replace(documentLogo, embeddedLogo);
}

export function renderBillingDocumentPdf(
  snapshot: DocumentSnapshot,
  issuer: DocumentIssuer,
  renderer: HtmlToPdfRenderer,
): Promise<Uint8Array> {
  return renderer.render(renderBillingDocumentHtml(snapshot, issuer));
}
