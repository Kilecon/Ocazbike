import { Eye, EyeOff } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "./Input";

/**
 * Labelled password field with a button revealing what was typed. The label
 * sits beside the field, not around it, so the button does not rename it.
 */
export function PasswordInput({
  id,
  label,
  ...props
}: Omit<ComponentProps<typeof Input>, "type" | "endAdornment"> & {
  id: string;
  label: string;
}) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const toggleLabel = t(visible ? "hidePassword" : "showPassword");
  return (
    <div className="oz-field">
      <label htmlFor={id}>{label}</label>
      <Input
        {...props}
        id={id}
        type={visible ? "text" : "password"}
        endAdornment={
          <button
            type="button"
            className="grid size-8 place-items-center rounded text-muted hover:text-foreground oz-focus-ring"
            aria-label={toggleLabel}
            aria-pressed={visible}
            title={toggleLabel}
            onClick={() => setVisible((current) => !current)}
          >
            {visible ? (
              <EyeOff className="size-5" aria-hidden="true" />
            ) : (
              <Eye className="size-5" aria-hidden="true" />
            )}
          </button>
        }
      />
    </div>
  );
}
