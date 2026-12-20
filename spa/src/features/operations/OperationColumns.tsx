import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { formatLocalDate } from "@/shared/lib/date";
import { ColumnTitle, type GridColumn } from "@/shared/ui/Grid";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { TruncatedCellText } from "@/shared/ui/TruncatedCellText";
import { listDescriptions, summarizeLines } from "./model/billingLines";
import { OperationDocuments } from "./OperationDocuments";
import { emailableSnapshot, OperationEmailButton } from "./OperationEmail";
import { EstimatedEndDate, formatServiceDate } from "./RepairDates";
import type { BillingDocumentType, BillingOperationListItemDTO } from "./types";

export function useOperationColumns({
  type,
  statusFilter,
}: Readonly<{
  type?: BillingDocumentType;
  statusFilter?: ReactNode;
}>): GridColumn<BillingOperationListItemDTO>[] {
  const { t, i18n } = useTranslation();
  return [
    {
      key: "client",
      title: <ColumnTitle title={t("client")} subtitle={t("clientEmail")} />,
      render: (item) => (
        <div className="grid gap-1">
          <span className="font-semibold text-foreground">
            {item.client.firstname} {item.client.lastname}
          </span>
          <span className="text-xs text-muted">{item.client.email || "—"}</span>
        </div>
      ),
    },
    {
      key: "serviceEnd",
      title: (
        <ColumnTitle
          title={t("columnEndDate")}
          subtitle={t("columnStartDate")}
        />
      ),
      render: (item) => (
        <div className="grid gap-1">
          <EstimatedEndDate
            value={item.serviceEndAt}
            closedAt={item.closedAt}
            language={i18n.language}
          />
          <span className="text-xs text-muted">
            {item.serviceStartAt === null
              ? "—"
              : formatServiceDate(item.serviceStartAt, i18n.language)}
          </span>
        </div>
      ),
    },
    {
      key: "closedAt",
      title: (
        <ColumnTitle
          title={t("columnClosedDate")}
          subtitle={t("columnCreatedDate")}
        />
      ),
      render: (item) => (
        <div className="grid gap-1">
          <span>
            {item.closedAt === null
              ? "—"
              : formatLocalDate(item.closedAt, i18n.language)}
          </span>
          <span className="text-xs text-muted">
            {formatLocalDate(item.date, i18n.language)}
          </span>
        </div>
      ),
    },
    {
      key: "summary",
      title:
        type === "repair" ? (
          <ColumnTitle title={t("operationSummary")} subtitle={t("comment")} />
        ) : (
          t("operationSummary")
        ),
      minWidth: "11rem",
      render: (item) =>
        type === "repair" ? (
          <div className="grid gap-1">
            <TruncatedCellText
              text={summarizeLines(item.lines) || "—"}
              tooltip={listDescriptions(item.lines) || undefined}
            />
            <TruncatedCellText
              className="text-xs text-muted line-clamp-1"
              text={item.comment || "—"}
            />
          </div>
        ) : (
          <TruncatedCellText
            text={item.comment || summarizeLines(item.lines) || "—"}
            tooltip={
              item.comment
                ? undefined
                : listDescriptions(item.lines) || undefined
            }
          />
        ),
    },
    {
      key: "status",
      title: t("status"),
      filter: statusFilter,
      render: (item) => <StatusBadge status={item.status} />,
    },
    {
      key: "quote",
      title: t("settingsQuoteTemplate"),
      render: (item) => (
        <OperationDocuments
          operationId={item.id}
          type={type ?? item.type}
          snapshots={item.snapshots}
          kinds={["quote"]}
          labels={{
            quote: t("openQuote"),
            invoice: t("openInvoice"),
            missingQuote: t("missingQuote"),
            missingInvoice: t("missingInvoice"),
          }}
        />
      ),
    },
    {
      key: "invoice",
      title: t("settingsInvoiceTemplate"),
      render: (item) => (
        <OperationDocuments
          operationId={item.id}
          type={type ?? item.type}
          snapshots={item.snapshots}
          kinds={["invoice"]}
          labels={{
            quote: t("openQuote"),
            invoice: t("openInvoice"),
            missingQuote: t("missingQuote"),
            missingInvoice: t("missingInvoice"),
          }}
        />
      ),
    },
    {
      key: "emailStatus",
      title: t("emailDeliveryStatus"),
      render: (item) => {
        const sentAt = emailableSnapshot(item.snapshots)?.emailSentAt;
        return sentAt
          ? t("emailSentOn", { date: formatLocalDate(sentAt, i18n.language) })
          : t("emailNotSent");
      },
    },
    {
      key: "actions",
      title: t("usersActions"),
      render: (item) => (
        <OperationEmailButton
          operationId={item.id}
          clientEmail={item.client.email}
          snapshots={item.snapshots}
          language={i18n.language}
        />
      ),
    },
  ];
}
