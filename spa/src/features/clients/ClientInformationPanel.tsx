import { ArrowRightLeft, Pencil } from "lucide-react";
import type { SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { AddressInput } from "@/shared/ui/AddressInput";
import { Button } from "@/shared/ui/Button";
import { ModalFooter } from "@/shared/ui/Modal";
import { ClientTextField } from "./ClientTextField";
import { formatClientFirstName, formatClientLastName } from "./format";

export interface ClientForm {
  firstname: string;
  lastname: string;
  email: string;
  phonenumber: string;
  address: string;
  addressComplement: string;
  identityCardNumber: string;
  privatenote: string;
  isProfessional: boolean;
  siret: string;
  companyName: string;
}

export function ClientInformationPanel({
  form,
  createdAt,
  hasChanges,
  complete,
  showTypeSelector,
  canEdit,
  editing,
  saving,
  onEdit,
  onSwitchType,
  onChange,
  onCancel,
  onSubmit,
}: Readonly<{
  form: ClientForm;
  createdAt: string | null;
  hasChanges: boolean;
  complete: boolean;
  showTypeSelector: boolean;
  canEdit: boolean;
  editing: boolean;
  saving: boolean;
  onEdit: () => void;
  onSwitchType: () => void;
  onChange: (field: keyof ClientForm, value: string | boolean) => void;
  onCancel: () => void;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
}>) {
  const { t } = useTranslation();
  const readOnly = !editing;
  const mark = (label: string) => (editing ? `${label}*` : label);

  return (
    <section className="oz-card mx-auto">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border p-4">
        {showTypeSelector ? (
          <fieldset
            className="relative grid w-full grid-cols-2 border-0 p-0"
            aria-label={t("clientType")}
          >
            <button
              className={`min-h-11 bg-transparent px-3 pb-3 text-sm font-semibold transition-colors ${form.isProfessional ? "text-muted" : "text-primary"}`}
              id="client-type-individual"
              type="button"
              aria-pressed={!form.isProfessional}
              onClick={() => onChange("isProfessional", false)}
            >
              {t("individualClient")}
            </button>
            <button
              className={`min-h-11 bg-transparent px-3 pb-3 text-sm font-semibold transition-colors ${form.isProfessional ? "text-primary" : "text-muted"}`}
              id="client-type-professional"
              type="button"
              aria-pressed={form.isProfessional}
              onClick={() => onChange("isProfessional", true)}
            >
              {t("professionalClient")}
            </button>
            <span
              className={`absolute inset-x-0 bottom-0 h-0.5 w-1/2 bg-primary transition-transform duration-300 ease-in-out ${form.isProfessional ? "translate-x-full" : ""}`}
              aria-hidden="true"
            />
          </fieldset>
        ) : (
          <h2 className="oz-card-title m-0 text-foreground">
            {t("clientInformation")}
          </h2>
        )}
        {!showTypeSelector && canEdit && !editing && (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" onClick={onSwitchType}>
              <ArrowRightLeft size="1rem" aria-hidden="true" />
              {t(
                form.isProfessional
                  ? "switchToIndividual"
                  : "switchToProfessional",
              )}
            </Button>
            <Button type="button" onClick={onEdit}>
              <Pencil size="1rem" aria-hidden="true" />
              {t("editClient")}
            </Button>
          </div>
        )}
      </header>

      <form className="grid gap-5 p-5" onSubmit={onSubmit}>
        <fieldset
          className="grid min-w-0 grid-cols-2 gap-x-5 gap-y-5 border-0 p-0 max-[45rem]:grid-cols-1"
          disabled={saving || readOnly}
        >
          <legend className="sr-only">{t("clientInformation")}</legend>
          <ClientTextField
            id="client-firstname"
            className="capitalize"
            label={mark(t("clientFirstName"))}
            value={form.firstname}
            pattern={String.raw`.*\S.*`}
            required
            readOnly={readOnly}
            onChange={(value) => onChange("firstname", value)}
            onBlur={() =>
              onChange("firstname", formatClientFirstName(form.firstname))
            }
          />
          <ClientTextField
            id="client-lastname"
            className="uppercase"
            label={mark(t("clientLastName"))}
            value={form.lastname}
            pattern={String.raw`.*\S.*`}
            required
            readOnly={readOnly}
            onChange={(value) => onChange("lastname", value)}
            onBlur={() =>
              onChange("lastname", formatClientLastName(form.lastname))
            }
          />
          <ClientTextField
            id="client-email"
            label={t("clientEmail")}
            type="email"
            autoComplete="email"
            value={form.email}
            required={!form.phonenumber.trim()}
            readOnly={readOnly}
            onChange={(value) => onChange("email", value)}
          />
          <ClientTextField
            id="client-phone"
            label={t("clientPhone")}
            type="tel"
            autoComplete="tel"
            maxLength={40}
            value={form.phonenumber}
            required={!form.email.trim()}
            readOnly={readOnly}
            onChange={(value) => onChange("phonenumber", value)}
          />
          <label className="oz-field" htmlFor="client-address">
            {t("clientAddress")}
            <AddressInput
              id="client-address"
              value={form.address}
              readOnly={readOnly}
              placeholder={readOnly ? "—" : t("enterText")}
              onChange={(value) => onChange("address", value)}
            />
          </label>
          <ClientTextField
            id="client-address-complement"
            label={t("clientAddressComplement")}
            value={form.addressComplement}
            readOnly={readOnly}
            onChange={(value) => onChange("addressComplement", value)}
          />
          {form.isProfessional ? (
            <>
              <ClientTextField
                id="client-company"
                label={t("clientCompanyName")}
                value={form.companyName}
                readOnly={readOnly}
                onChange={(value) => onChange("companyName", value)}
              />
              <ClientTextField
                id="client-siret"
                label={t("clientSiret")}
                value={form.siret}
                readOnly={readOnly}
                onChange={(value) => onChange("siret", value)}
              />
            </>
          ) : (
            <ClientTextField
              id="client-identity-card-number"
              label={t("clientIdentityCardNumber")}
              value={form.identityCardNumber}
              readOnly={readOnly}
              onChange={(value) => onChange("identityCardNumber", value)}
            />
          )}
          {createdAt && (
            <ClientTextField
              id="client-since"
              label={t("clientSince")}
              value={createdAt}
              readOnly
              onChange={() => {}}
            />
          )}
          <div className="col-span-full">
            <ClientTextField
              id="client-private-note"
              label={t("clientPrivateNote")}
              value={form.privatenote}
              multiline
              readOnly={readOnly}
              onChange={(value) => onChange("privatenote", value)}
            />
          </div>
        </fieldset>
        {editing && (
          <ModalFooter className="border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={onCancel}
            >
              {t("cancel")}
            </Button>
            <Button
              type="submit"
              disabled={
                saving || !complete || (!showTypeSelector && !hasChanges)
              }
            >
              {saving ? t("loading") : t("saveClient")}
            </Button>
          </ModalFooter>
        )}
      </form>
    </section>
  );
}
