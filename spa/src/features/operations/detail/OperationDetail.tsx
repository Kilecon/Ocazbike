import { X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formatLocalDate } from "@/shared/lib/date";
import { Button } from "@/shared/ui/Button";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import {
  acceptQuote,
  completeOperation,
  payOperation,
  rejectQuote,
} from "../api";
import { EmailToggle } from "../EmailToggle";
import {
  availableTransitions,
  awaitsPayment,
  closedAtOf,
  hasZeroTotal,
  type OperationSuccessMessage,
} from "../model/workflow";
import { OPERATION_TITLE_KEYS } from "../sections";
import type { BillingOperationDTO, BillingPaymentMethod } from "../types";
import { OperationActions } from "./OperationActions";
import { OperationDocumentsList } from "./OperationDocumentsList";
import { OperationLinesTable } from "./OperationLinesTable";
import { OperationSummary } from "./OperationSummary";

const transitionRequests = {
  accept: acceptQuote,
  reject: rejectQuote,
  complete: completeOperation,
} as const;

const paymentOptions = [
  ["card", "payment_card"],
  ["cheque", "payment_cheque"],
  ["bank_transfer", "payment_bank_transfer"],
  ["cash", "payment_cash"],
] as const satisfies ReadonlyArray<readonly [BillingPaymentMethod, string]>;

export function OperationDetail({
  operation,
  loading,
  saving,
  title,
  language,
  onBack,
  onAction,
  onReload,
}: Readonly<{
  operation: BillingOperationDTO | null;
  loading: boolean;
  saving: boolean;
  title?: string;
  language: string;
  onBack: () => void;
  onAction: (
    action: () => Promise<BillingOperationDTO>,
    successMessage: OperationSuccessMessage,
  ) => Promise<void>;
  onReload: () => Promise<void>;
}>) {
  const { t } = useTranslation();
  const [sendInvoiceEmail, setSendInvoiceEmail] = useState(true);
  const [paymentMethod, setPaymentMethod] =
    useState<BillingPaymentMethod>("card");

  if (loading) {
    return (
      <output className="block p-5 text-sm text-muted">{t("loading")}</output>
    );
  }
  if (!operation) {
    return (
      <section className="oz-card mx-auto max-w-[77.5rem] p-5">
        <p className="text-muted">{t("operationNotFound")}</p>
      </section>
    );
  }

  const clientEmail = operation.client.email?.trim() ?? "";
  const zeroTotal = hasZeroTotal(operation);
  let payment: "zero" | "due" | "none" = "none";
  if (awaitsPayment(operation)) {
    payment = zeroTotal ? "zero" : "due";
  }
  const formatDate = (timestamp: number | null) =>
    timestamp === null
      ? t("notSpecified")
      : formatLocalDate(timestamp, language);

  return (
    <div className="flex max-h-[calc(100dvh-2.125rem)] min-h-0 flex-col">
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-border p-5">
        <h2 className="oz-card-title m-0 min-w-0 break-words text-foreground">
          {title ?? t(OPERATION_TITLE_KEYS[operation.type])} ·{" "}
          {t("operationNumber", { id: operation.id })}
        </h2>
        <div className="flex shrink-0 items-center gap-3">
          <StatusBadge status={operation.status} />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={saving}
            aria-label={t("modalClose")}
            onClick={onBack}
          >
            <X size="1.25rem" aria-hidden="true" />
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-5">
        <OperationSummary
          operation={operation}
          closedAt={closedAtOf(operation)}
          formatDate={formatDate}
        />
        {operation.snapshots.length > 0 && (
          <OperationDocumentsList
            operation={operation}
            formatDate={formatDate}
            language={language}
          />
        )}
        <OperationLinesTable lines={operation.lines} />
        {payment === "due" && (
          <div className="mt-4 shrink-0 space-y-3">
            <EmailToggle
              id="operation-send-invoice-email"
              variant="switch"
              label={t("sendInvoiceEmail")}
              labelClassName="gap-3 text-sm"
              checked={sendInvoiceEmail && clientEmail !== ""}
              disabled={saving}
              missingEmail={!clientEmail}
              onChange={setSendInvoiceEmail}
            />
            <fieldset className="m-0 min-w-0 border-0 p-0 text-sm text-foreground">
              <legend className="p-0 text-xs font-medium text-muted">
                {t("paymentMethod")}
              </legend>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                {paymentOptions.map(([value, label]) => (
                  <label
                    key={value}
                    className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap"
                  >
                    <input
                      className="size-4 accent-primary"
                      type="radio"
                      name="operation-payment-method"
                      value={value}
                      checked={paymentMethod === value}
                      onChange={() => setPaymentMethod(value)}
                    />
                    {t(label)}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        )}
      </div>

      <OperationActions
        saving={saving}
        payment={payment}
        transitions={availableTransitions(operation)}
        onClose={onBack}
        onPay={() =>
          void onAction(
            () =>
              payOperation(
                operation.id,
                paymentMethod,
                sendInvoiceEmail && clientEmail !== "",
              ),
            "operationPaid",
          )
        }
        onTransition={({ transition, success }) =>
          void onAction(
            () => transitionRequests[transition](operation.id),
            success,
          ).then(onReload)
        }
      />
    </div>
  );
}
