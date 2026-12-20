import { CircleCheck } from "lucide-react";
import { type ComponentProps, type ReactNode, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/shared/lib/cn";
import errorDark from "../../../public/assets/input-error-dark.svg";
import errorLight from "../../../public/assets/input-error-light.svg";

type InputProps = ComponentProps<"input"> & {
  error?: string;
  hint?: string;
  hintTone?: "default" | "success";
  endAdornment?: ReactNode;
  containerClassName?: string;
};

/**
 * Text field. The additional text (hint or error) is laid over the gap below
 * the field, so showing it never moves the surrounding fields.
 */
function Input({
  className,
  containerClassName,
  type,
  error,
  hint,
  hintTone = "default",
  endAdornment,
  onChange,
  onBlur,
  onInvalid,
  "aria-describedby": describedBy,
  ...props
}: InputProps) {
  const { t } = useTranslation();
  const errorId = useId();
  const hintId = useId();
  const [nativeError, setNativeError] = useState("");
  const message =
    error ||
    (props.required === false && !String(props.value ?? "").trim()
      ? ""
      : nativeError);
  const validationMessage = (field: HTMLInputElement) => {
    if (field.validity.valueMissing) return t("requiredField");
    if (type === "tel" && field.validity.patternMismatch)
      return t("invalidPhone");
    return field.validationMessage;
  };
  const succeeded = !message && Boolean(hint) && hintTone === "success";
  const showsStatusIcon = Boolean(message || succeeded);
  const errorIconPosition = endAdornment ? "right-10" : "right-1";
  let endPadding = "pr-2";
  if (endAdornment && showsStatusIcon) endPadding = "pr-17";
  else if (endAdornment) endPadding = "pr-11";
  else if (showsStatusIcon) endPadding = "pr-8";
  let additionalId: string | undefined;
  if (message) additionalId = errorId;
  else if (hint) additionalId = hintId;

  return (
    <span className={cn("relative grid min-w-0 w-full", containerClassName)}>
      <input
        data-slot="input"
        type={type}
        className={cn(
          "oz-input flex w-full py-2 pl-2 text-left font-normal placeholder:text-muted",
          endPadding,
          succeeded && "border-[var(--oz-primary-dark)]",
          className,
        )}
        {...props}
        aria-invalid={message ? true : props["aria-invalid"]}
        aria-describedby={
          [describedBy, additionalId].filter(Boolean).join(" ") || undefined
        }
        onInvalid={(event) => {
          const field = event.currentTarget;
          setNativeError(validationMessage(field));
          if (field.validity.valueMissing) field.setCustomValidity("");
          onInvalid?.(event);
          event.preventDefault();
          if (
            field.form?.querySelector(
              "input:invalid, select:invalid, textarea:invalid",
            ) === field
          )
            field.focus();
        }}
        onChange={(event) => {
          onChange?.(event);
          if (nativeError)
            setNativeError(validationMessage(event.currentTarget));
        }}
        onBlur={(event) => {
          onBlur?.(event);
          if (event.currentTarget.value && !event.currentTarget.validity.valid)
            setNativeError(validationMessage(event.currentTarget));
        }}
      />
      {message && (
        <>
          <img
            src={errorLight}
            className={cn(
              "pointer-events-none absolute top-2.5 size-5 dark:hidden",
              errorIconPosition,
            )}
            alt=""
          />
          <img
            src={errorDark}
            className={cn(
              "pointer-events-none absolute top-2.5 hidden size-5 dark:block",
              errorIconPosition,
            )}
            alt=""
          />
        </>
      )}
      {succeeded && (
        <CircleCheck
          className={cn(
            "pointer-events-none absolute top-2.5 size-5 text-primary-text",
            errorIconPosition,
          )}
          aria-hidden="true"
        />
      )}
      {endAdornment && (
        <span className="absolute top-0 right-1 grid h-full min-w-8 place-items-center">
          {endAdornment}
        </span>
      )}
      {message && (
        <span
          id={errorId}
          className="oz-additional-text text-destructive"
          role="alert"
        >
          {message}
        </span>
      )}
      {!message && hint && (
        <span
          id={hintId}
          className={cn(
            "oz-additional-text",
            hintTone === "success" ? "text-primary-text" : "text-muted",
          )}
        >
          {hint}
        </span>
      )}
    </span>
  );
}

export { Input };
