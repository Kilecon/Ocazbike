import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "./Button";
import { Modal, ModalFooter, ModalHeader } from "./Modal";

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  negative = false,
  busy = false,
  onConfirm,
  onCancel,
}: Readonly<{
  title: string;
  message: string;
  confirmLabel: string;
  negative?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}>) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <Modal
      aria-labelledby={titleId}
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      onClose={onCancel}
    >
      <div>
        <ModalHeader
          titleId={titleId}
          title={title}
          onClose={onCancel}
          closeDisabled={busy}
          bordered
        />
        <p className="m-0 p-5 text-base text-foreground">{message}</p>
        <ModalFooter legend={false} bordered>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={onCancel}
          >
            {t("cancel")}
          </Button>
          <Button
            type="button"
            variant={negative ? "destructive" : "default"}
            disabled={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </ModalFooter>
      </div>
    </Modal>
  );
}
