import { type SubmitEvent, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { Modal, ModalFooter, ModalHeader } from "@/shared/ui/Modal";
import type { SupportRequestType } from "./types";

export interface SupportRequestForm {
  type: SupportRequestType;
  title: string;
  description: string;
}

export function CreateSupportDialog({
  open,
  saving,
  onClose,
  onSubmit,
}: Readonly<{
  open: boolean;
  saving: boolean;
  onClose: () => void;
  onSubmit: (form: SupportRequestForm) => void;
}>) {
  const { t } = useTranslation();
  const [type, setType] = useState<SupportRequestType>("SR");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (open) {
      setType("SR");
      setTitle("");
      setDescription("");
    }
  }, [open]);

  if (!open) return null;

  const complete = title.trim() !== "" && description.trim() !== "";

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit({ type, title, description });
  };

  return (
    <Modal aria-labelledby="create-support-dialog-title" onClose={onClose}>
      <form onSubmit={submit}>
        <ModalHeader
          titleId="create-support-dialog-title"
          title={t("supportNewRequest")}
          subtitle={t("supportIntro")}
          onClose={onClose}
          closeDisabled={saving}
          bordered
        />
        <div className="grid gap-5 p-5">
          <fieldset className="m-0 grid gap-2 border-0 p-0">
            <legend className="mb-2 text-xs font-medium text-foreground">
              {t("supportType")}
            </legend>
            {(["SR", "INC", "BUG"] as const).map((requestType) => (
              <label
                key={requestType}
                className="flex min-h-10 cursor-pointer items-center gap-3 text-base text-foreground"
              >
                <input
                  className="size-4 accent-primary"
                  type="radio"
                  name="support-type"
                  value={requestType}
                  checked={type === requestType}
                  onChange={() => setType(requestType)}
                />
                <span>{t(`supportType_${requestType}`)}</span>
                <span className="text-xs text-muted">{requestType}</span>
              </label>
            ))}
          </fieldset>
          <label className="oz-field" htmlFor="support-title-input">
            {t("supportRequestTitle")}*
            <Input
              id="support-title-input"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={200}
              pattern={String.raw`.*\S.*`}
              required
            />
          </label>
          <label className="oz-field" htmlFor="support-description">
            {t("supportDescription")}*
            <textarea
              id="support-description"
              className="oz-input min-h-[9.375rem] w-full resize-y px-2 py-2 text-foreground"
              value={description}
              onChange={(event) => {
                const value = event.target.value;
                event.target.setCustomValidity(
                  value && !value.trim() ? t("requiredField") : "",
                );
                setDescription(value);
              }}
              rows={7}
              maxLength={5000}
              required
            />
          </label>
        </div>
        <ModalFooter bordered>
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={onClose}
          >
            {t("cancel")}
          </Button>
          <Button type="submit" disabled={saving || !complete}>
            {saving ? t("saving") : t("supportSubmit")}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
