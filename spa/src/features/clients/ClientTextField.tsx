import { useTranslation } from "react-i18next";
import { Input } from "@/shared/ui/Input";
import { PhoneInput } from "@/shared/ui/PhoneInput";

interface ClientTextFieldProps {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly required?: boolean;
  readonly readOnly?: boolean;
  readonly type?: string;
  readonly multiline?: boolean;
  readonly className?: string;
  readonly pattern?: string;
  readonly maxLength?: number;
  readonly autoComplete?: string;
  readonly onBlur?: () => void;
  readonly onChange: (value: string) => void;
}

const EMPTY_PLACEHOLDER = "—";

export function ClientTextField({
  id,
  label,
  value,
  required = false,
  readOnly = false,
  type = "text",
  multiline = false,
  className,
  pattern,
  maxLength,
  autoComplete,
  onBlur,
  onChange,
}: ClientTextFieldProps) {
  const { t } = useTranslation();
  const FieldInput = type === "tel" ? PhoneInput : Input;
  const placeholder = readOnly ? EMPTY_PLACEHOLDER : t("enterText");
  return (
    <label className="oz-field" htmlFor={id}>
      {label}
      {multiline ? (
        <textarea
          className="oz-input min-h-24 w-full px-2 py-2 font-normal"
          id={id}
          value={value}
          required={required}
          readOnly={readOnly}
          placeholder={placeholder}
          maxLength={maxLength}
          autoComplete={autoComplete}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <FieldInput
          className={className}
          id={id}
          type={type}
          value={value}
          required={required}
          readOnly={readOnly}
          placeholder={placeholder}
          pattern={pattern}
          maxLength={maxLength}
          autoComplete={autoComplete}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        />
      )}
    </label>
  );
}
