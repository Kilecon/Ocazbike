import { useTranslation } from "react-i18next";
import { cn } from "@/shared/lib/cn";

export function EmailToggle({
  id,
  label,
  labelClassName,
  checked,
  disabled,
  missingEmail,
  onChange,
  variant = "checkbox",
}: Readonly<{
  id: string;
  label: string;
  labelClassName?: string;
  checked: boolean;
  disabled: boolean;
  missingEmail: boolean;
  onChange: (checked: boolean) => void;
  variant?: "checkbox" | "switch";
}>) {
  const { t } = useTranslation();
  const hintId = `${id}-hint`;
  return (
    <div className="relative grid gap-1">
      <label
        className={cn(
          variant === "switch"
            ? "flex items-center gap-4 text-base font-normal text-foreground"
            : "flex items-center gap-2 text-sm font-semibold text-foreground",
          labelClassName,
        )}
        htmlFor={id}
      >
        <input
          id={id}
          type="checkbox"
          className={
            variant === "switch" ? "oz-quote-switch" : "size-4 accent-primary"
          }
          role={variant === "switch" ? "switch" : undefined}
          aria-checked={variant === "switch" ? checked : undefined}
          checked={checked}
          disabled={disabled || missingEmail}
          aria-describedby={missingEmail ? hintId : undefined}
          onChange={(event) => onChange(event.target.checked)}
        />
        {label}
      </label>
      {missingEmail && (
        <p id={hintId} className="oz-additional-text m-0 w-max text-muted">
          {t("clientEmailMissingHint")}
        </p>
      )}
    </div>
  );
}
