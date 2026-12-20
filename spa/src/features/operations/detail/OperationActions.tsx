import { X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/shared/ui/Button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { Select } from "@/shared/ui/Select";
import type { OperationTransition } from "../model/workflow";
import type { BillingPaymentMethod } from "../types";

const paymentOptions = [
  ["card", "payment_card"],
  ["cheque", "payment_cheque"],
  ["bank_transfer", "payment_bank_transfer"],
  ["cash", "payment_cash"],
] as const satisfies ReadonlyArray<readonly [BillingPaymentMethod, string]>;

function inDisplayOrder(transitions: OperationTransition[]) {
  const rank = (transition: OperationTransition) =>
    transition.transition === "reject" ? 0 : 1;
  return [...transitions].sort((a, b) => rank(a) - rank(b));
}

export function OperationActions({
  saving,
  payment,
  transitions,
  onClose,
  onPay,
  onTransition,
}: Readonly<{
  saving: boolean;
  payment: "none" | "due" | "zero";
  transitions: OperationTransition[];
  onClose: () => void;
  onPay: (method: BillingPaymentMethod) => void;
  onTransition: (transition: OperationTransition) => void;
}>) {
  const { t } = useTranslation();
  const [paymentMethod, setPaymentMethod] =
    useState<BillingPaymentMethod>("card");
  const [pendingRejection, setPendingRejection] =
    useState<OperationTransition | null>(null);

  return (
    <footer className="flex shrink-0 flex-wrap items-end justify-end gap-3 border-t border-border p-5 max-[35rem]:[&>button]:w-full">
      <Button
        type="button"
        variant="outline"
        disabled={saving}
        onClick={onClose}
      >
        <X size="1.125rem" aria-hidden="true" />
        {t("closeRepair")}
      </Button>
      {payment === "zero" && (
        <p className="m-0 text-sm text-muted">{t("zeroInvoicePaid")}</p>
      )}
      {payment === "due" && (
        <>
          <label
            className="grid gap-1 text-sm text-foreground"
            htmlFor="operation-payment-method"
          >
            {t("paymentMethod")}
            <Select
              id="operation-payment-method"
              containerClassName="min-w-44"
              value={paymentMethod}
              onChange={(event) => {
                const selected = paymentOptions.find(
                  ([value]) => value === event.target.value,
                )?.[0];
                if (selected) setPaymentMethod(selected);
              }}
            >
              {paymentOptions.map(([value, label]) => (
                <option key={value} value={value}>
                  {t(label)}
                </option>
              ))}
            </Select>
          </label>
          <Button
            type="button"
            disabled={saving}
            onClick={() => onPay(paymentMethod)}
          >
            {t("markPaid")}
          </Button>
        </>
      )}
      {inDisplayOrder(transitions).map((transition) =>
        transition.transition === "reject" ? (
          <Button
            type="button"
            key={transition.label}
            variant="outline"
            negative
            disabled={saving}
            onClick={() => setPendingRejection(transition)}
          >
            {t(transition.label)}
          </Button>
        ) : (
          <Button
            type="button"
            key={transition.label}
            disabled={saving}
            onClick={() => onTransition(transition)}
          >
            {t(transition.label)}
          </Button>
        ),
      )}
      {pendingRejection && (
        <ConfirmDialog
          title={t("rejectQuoteConfirmTitle")}
          message={t("rejectQuoteConfirmMessage")}
          confirmLabel={t("rejectQuote")}
          negative
          busy={saving}
          onCancel={() => setPendingRejection(null)}
          onConfirm={() => {
            onTransition(pendingRejection);
            setPendingRejection(null);
          }}
        />
      )}
    </footer>
  );
}
