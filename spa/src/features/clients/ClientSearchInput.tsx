import { Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Input } from "@/shared/ui/Input";

export function ClientSearchInput({
  id,
  value,
  onChange,
}: Readonly<{
  id: string;
  value: string;
  onChange: (value: string) => void;
}>) {
  const { t } = useTranslation();
  return (
    <Input
      className="min-w-0"
      id={id}
      type="search"
      aria-label={t("searchClient")}
      maxLength={50}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={t("clientSearchPlaceholder")}
      endAdornment={
        <Search
          className="pointer-events-none size-5 text-muted"
          aria-hidden="true"
        />
      }
    />
  );
}
