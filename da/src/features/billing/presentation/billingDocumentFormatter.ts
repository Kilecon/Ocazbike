import type {
  BillingDocumentFormatter,
  HtmlToPdfRenderer,
} from "../application/ports";
import { composeBillingEmail } from "./billingEmailMessage";
import { renderBillingDocumentPdf } from "./renderBillingDocumentPdf";

export function billingDocumentFormatter(
  pdfRenderer: HtmlToPdfRenderer,
): BillingDocumentFormatter {
  return {
    composeEmail: composeBillingEmail,
    renderPdf: (snapshot, issuer) =>
      renderBillingDocumentPdf(snapshot, issuer, pdfRenderer),
  };
}
