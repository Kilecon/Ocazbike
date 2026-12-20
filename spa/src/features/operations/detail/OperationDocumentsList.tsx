import { useTranslation } from "react-i18next";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { OperationDocuments } from "../OperationDocuments";
import { OperationEmailButton } from "../OperationEmail";
import type { BillingOperationDTO } from "../types";

export function OperationDocumentsList({
  operation,
  formatDate,
  language,
}: Readonly<{
  operation: BillingOperationDTO;
  formatDate: (timestamp: number | null) => string;
  language: string;
}>) {
  const { t } = useTranslation();
  return (
    <section
      className="grid shrink-0 gap-3 border-t border-border py-5"
      aria-label={t("billingDocuments")}
    >
      {operation.snapshots.map((snapshot) => {
        const payloadDocumentNumber = snapshot.payload.documentNumber;
        const documentNumber =
          typeof payloadDocumentNumber === "string" ||
          typeof payloadDocumentNumber === "number"
            ? String(payloadDocumentNumber)
            : "";
        return (
          <div className="flex items-center gap-3" key={snapshot.kind}>
            <article className="flex min-w-0 flex-1 flex-wrap items-center gap-3 rounded-[var(--oz-figma-tokens-sizes-radius-xs)] border border-border px-4 py-2">
              <OperationDocuments
                operationId={operation.id}
                type={operation.type}
                snapshots={[snapshot]}
                kinds={[snapshot.kind]}
                labels={{
                  quote: t("openQuote"),
                  invoice: t("openInvoice"),
                  missingQuote: t("missingQuote"),
                  missingInvoice: t("missingInvoice"),
                }}
              />
              <strong className="min-w-0 text-base font-semibold text-foreground">
                {snapshot.kind === "quote"
                  ? t("quoteNumber", { number: documentNumber })
                  : t("invoiceNumber", { number: documentNumber })}
              </strong>
              <small className="text-xs text-muted">
                {snapshot.emailSentAt
                  ? t("emailSentOn", {
                      date: formatDate(snapshot.emailSentAt),
                    })
                  : t("emailNotSent")}
              </small>
              <span className="ml-auto">
                <StatusBadge status={snapshot.status} />
              </span>
            </article>
            <OperationEmailButton
              operationId={operation.id}
              clientEmail={operation.client.email}
              snapshots={[snapshot]}
              language={language}
            />
          </div>
        );
      })}
    </section>
  );
}
