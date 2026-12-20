import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@/shared/ui/Input";
import type { BillingOperationDTO } from "../types";

function ReadOnlyField({
  label,
  value,
  className,
}: Readonly<{ label: string; value: string; className?: string }>) {
  const id = useId();
  return (
    <div className={`oz-field ${className ?? ""}`}>
      <label htmlFor={id}>{label}</label>
      <Input id={id} value={value} placeholder="—" disabled />
    </div>
  );
}

export function OperationSummary({
  operation,
  closedAt,
  formatDate,
}: Readonly<{
  operation: BillingOperationDTO;
  closedAt: number | null;
  formatDate: (timestamp: number | null) => string;
}>) {
  const { t } = useTranslation();
  const { client } = operation;
  const invoice = operation.snapshots.find(({ kind }) => kind === "invoice");
  let invoiceStatus = t("notInvoiced");
  if (invoice) {
    invoiceStatus = t(
      invoice.status === "paid" ? "status_paid" : "status_payment_pending",
    );
  }
  const comment = operation.comment?.trim();
  const commentId = useId();

  return (
    <section className="grid shrink-0 gap-x-5 gap-y-5 pb-5 md:grid-cols-2">
      <ReadOnlyField
        label={t("client")}
        value={`${client.firstname} ${client.lastname}`}
      />
      <ReadOnlyField label={t("clientEmail")} value={client.email ?? ""} />
      <ReadOnlyField
        label={t("repairCreatedDate")}
        value={formatDate(operation.date)}
      />
      <ReadOnlyField
        label={t("repairClosedDate")}
        value={closedAt === null ? "" : formatDate(closedAt)}
      />
      <ReadOnlyField
        label={t("servicePeriod")}
        value={`${formatDate(operation.serviceStartAt ?? operation.date)} — ${formatDate(operation.serviceEndAt ?? closedAt)}`}
      />
      <ReadOnlyField label={t("invoicePayment")} value={invoiceStatus} />
      {invoice?.paymentMethod && (
        <ReadOnlyField
          label={t("paymentMethod")}
          value={t(`payment_${invoice.paymentMethod}`)}
        />
      )}
      {comment && (
        <div className="oz-field md:col-span-2">
          <label htmlFor={commentId}>{t("comment")}</label>
          <textarea
            id={commentId}
            className="oz-input max-h-24 min-h-16 w-full resize-none px-2 py-2 font-normal"
            value={comment}
            disabled
            rows={3}
          />
        </div>
      )}
    </section>
  );
}
