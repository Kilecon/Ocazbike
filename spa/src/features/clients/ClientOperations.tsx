import { useQueries } from "@tanstack/react-query";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { OperationsPage } from "@/features/operations/OperationsPage";
import { operationsQuery } from "@/features/operations/queries";
import { OPERATION_TITLE_KEYS } from "@/features/operations/sections";
import type { BillingDocumentType } from "@/features/operations/types";
import { StatusTabs } from "@/shared/ui/StatusTabs";

const OPERATION_TYPES = ["repair", "sale", "purchase", "rental"] as const;
type ClientOperationTab = "all" | BillingDocumentType;
const TABS: readonly ClientOperationTab[] = ["all", ...OPERATION_TYPES];

function ClientOperationsOfType({
  clientId,
  type,
}: Readonly<{ clientId: number; type: ClientOperationTab }>) {
  const [selectedOperationId, setSelectedOperationId] = useState<number | null>(
    null,
  );
  return (
    <OperationsPage
      type={type === "all" ? undefined : type}
      clientId={clientId}
      selectedOperationId={selectedOperationId}
      onSelectOperation={setSelectedOperationId}
    />
  );
}

/** One operation grid at a time, chosen with tabs that show their counts. */
export function ClientOperations({ clientId }: Readonly<{ clientId: number }>) {
  const { t } = useTranslation();
  const tabsId = useId();
  const panelId = `${tabsId}-panel`;
  const [tab, setTab] = useState<ClientOperationTab>("all");
  const totals = useQueries({
    queries: TABS.map((value) =>
      operationsQuery({
        clientId,
        type: value === "all" ? undefined : value,
        page: 1,
        limit: 1,
      }),
    ),
    combine: (results) =>
      results.map((result) => (result.isError ? null : result.data?.total)),
  });
  return (
    <div className="mx-auto mt-5 grid min-w-0">
      <StatusTabs<ClientOperationTab>
        id={tabsId}
        panelId={panelId}
        label={t("clientOperationsTabs")}
        selected={tab}
        onSelect={setTab}
        tabs={TABS.map((value, index) => ({
          value,
          label:
            value === "all"
              ? t("operationFilterAll")
              : t(OPERATION_TITLE_KEYS[value]),
          count: totals[index] ?? null,
        }))}
      />
      <div role="tabpanel" id={panelId} aria-labelledby={`${tabsId}-${tab}`}>
        <ClientOperationsOfType
          key={`${clientId}-${tab}`}
          type={tab}
          clientId={clientId}
        />
      </div>
    </div>
  );
}
