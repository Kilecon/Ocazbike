import { useQuery } from "@tanstack/react-query";
import { Inbox, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { clientsQuery } from "@/features/clients/queries";
import { isClientSearchable } from "@/features/clients/search";
import type { ClientListItemDTO } from "@/features/clients/types";
import { useDebouncedValue } from "@/shared/lib/useDebouncedValue";
import { Input } from "@/shared/ui/Input";
import { useErrorToast } from "@/shared/ui/useErrorToast";

export function ClientPicker({
  search,
  selected,
  onSearchChange,
  onSelect,
}: Readonly<{
  search: string;
  selected: ClientListItemDTO | null;
  onSearchChange: (search: string) => void;
  onSelect: (client: ClientListItemDTO) => void;
}>) {
  const { t } = useTranslation();
  const term = search.trim();
  const debouncedTerm = useDebouncedValue(term, 350);
  const enabled =
    !selected && isClientSearchable(debouncedTerm) && debouncedTerm === term;
  const matches = useQuery({
    ...clientsQuery({ page: 1, limit: 5, search: debouncedTerm }),
    enabled,
    placeholderData: undefined,
  });
  useErrorToast(matches.error, t("operationsLoadError"));
  const clientResults = enabled
    ? (matches.data?.clients.slice(0, 5) ?? [])
    : [];

  return (
    <div className="relative min-w-0">
      <label htmlFor="operation-client">
        {t("client")}*
        <Input
          id="operation-client"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={t("clientSearchPlaceholder")}
          maxLength={50}
          autoComplete="off"
          hint={t(selected ? "selectedClient" : "selectClientRequired")}
          hintTone={selected ? "success" : "default"}
          endAdornment={
            <Search
              className="pointer-events-none size-5 text-muted"
              aria-hidden="true"
            />
          }
          required
        />
      </label>
      {enabled && matches.isSuccess && clientResults.length === 0 && (
        <output className="absolute inset-x-0 top-full z-30 mt-1 grid justify-items-center gap-2 rounded border border-border bg-surface px-3 py-4 text-center text-sm text-muted shadow-lg">
          <Inbox className="size-6" aria-hidden="true" />
          {t("clientSearchEmpty")}
        </output>
      )}
      {clientResults.length > 0 && !selected && (
        <div
          className="absolute inset-x-0 top-full z-30 mt-1 grid max-h-52 overflow-auto rounded border border-border shadow-lg"
          role="listbox"
          aria-label={t("clientSearchResults")}
        >
          {clientResults.map((client) => (
            <button
              className="border-0 border-b border-border bg-surface px-3 py-2 text-left text-foreground hover:bg-surface-muted active:bg-surface-pressed"
              key={client.id}
              type="button"
              role="option"
              aria-selected="false"
              onClick={() => onSelect(client)}
            >
              {client.firstname} {client.lastname} · {client.email}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
