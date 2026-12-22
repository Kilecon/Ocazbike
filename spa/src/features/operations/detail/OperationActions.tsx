import { X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/shared/ui/Button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import type { OperationTransition } from "../model/workflow";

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
  onPay: () => void;
  onTransition: (transition: OperationTransition) => void;
}>) {
  const { t } = useTranslation();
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
        <Button type="button" disabled={saving} onClick={onPay}>
          {t("markPaid")}
        </Button>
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
