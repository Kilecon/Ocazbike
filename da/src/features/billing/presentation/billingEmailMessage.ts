import type { DocumentIssuer } from "@ocazbike/billing-documents";
import type { BillingEmailMessage } from "../application/ports";
import type { DocumentSnapshot, OperationRecord } from "../application/views";
import { documentTotal } from "../domain/documents";
import { formatPdfAmount, formatPdfDate } from "./renderBillingDocumentPdf";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** The email carrying a quote or an invoice to the client, signed by the shop. */
export function composeBillingEmail(
  operation: OperationRecord,
  snapshot: DocumentSnapshot,
  issuer: DocumentIssuer,
): BillingEmailMessage {
  const storeName = issuer.name || "Ocazbike";
  const number = snapshot.payload.documentNumber;
  const purchase = snapshot.payload.type === "purchase";
  let label = "facture";
  if (snapshot.kind === "quote") {
    label = purchase ? "devis de rachat" : "devis";
  } else if (purchase) {
    label = "facture de rachat";
  }
  const client = operation.client;
  const greetingName = client.isProfessional
    ? (client.companyName ?? `${client.firstname} ${client.lastname}`)
    : `${client.firstname} ${client.lastname}`;
  const amount = formatPdfAmount(documentTotal(snapshot.payload).toEuros());
  let details = `Montant à régler : ${amount}.`;
  if (snapshot.kind === "quote") {
    details = `Montant : ${amount}. Ce devis est valable jusqu’au ${formatPdfDate(snapshot.payload.validUntil)}.`;
  } else if (snapshot.status === "paid") {
    details = `Montant : ${amount}, réglé le ${formatPdfDate(snapshot.paidAt ?? snapshot.payload.date)}.`;
  }
  const phones = [issuer.phone, issuer.secondaryPhone]
    .filter(Boolean)
    .join(" / ");
  const signatureLines = [
    "Vente et Réparation de vélos",
    issuer.address,
    phones ? `Tél ${phones}` : "",
  ].filter(Boolean);
  const paragraphs = [
    `Bonjour ${greetingName.trim()},`,
    `Veuillez trouver ci-joint votre ${label} n° ${number}.`,
    details,
    "Nous restons à votre disposition pour toute question.",
    "Cordialement,",
  ];
  const signatureName = storeName.toUpperCase();
  const signatureDetails = signatureLines.join("\n");
  return {
    subject: `Votre ${label} ${number} - ${storeName}`,
    text: `${paragraphs.join("\n\n")}\n\n${signatureName}\n${signatureDetails}`,
    html: `<div style="font-family:Arial,sans-serif">${paragraphs
      .map(
        (paragraph) =>
          `<p>${escapeHtml(paragraph).replaceAll("\n", "<br>")}</p>`,
      )
      .join(
        "",
      )}</div><div style="font-family:Arial,sans-serif;font-size:13px;line-height:20px;color:#888"><span style="font-size:18px;font-weight:bold;color:#6aa84f">${escapeHtml(signatureName)}</span><br>${escapeHtml(signatureDetails).replace(/\r?\n/g, "<br>")}</div>`,
    filename: `${number || label}.pdf`,
  };
}
