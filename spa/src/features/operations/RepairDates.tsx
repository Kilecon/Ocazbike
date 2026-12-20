import { CircleAlert, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatLocalDate } from "@/shared/lib/date";
import { IconTooltip } from "@/shared/ui/IconTooltip";

export function formatServiceDate(value: number, language: string) {
  return new Intl.DateTimeFormat(language, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

function deadlineStatus(value: number, today = new Date()) {
  const end = new Date(value);
  const endDay = Date.UTC(
    end.getUTCFullYear(),
    end.getUTCMonth(),
    end.getUTCDate(),
  );
  const todayDay = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );
  if (endDay <= todayDay) return "overdue";
  if (endDay - todayDay === 86_400_000) return "tomorrow";
  return undefined;
}

export function DeadlineLegend() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
      <span className="inline-flex items-center gap-1">
        <CircleAlert className="size-4 text-destructive" aria-hidden="true" />
        {t("deadlineOverdue")}
      </span>
      <span className="inline-flex items-center gap-1">
        <TriangleAlert
          className="size-4 text-[var(--oz-warning-text)]"
          aria-hidden="true"
        />
        {t("deadlineTomorrow")}
      </span>
    </div>
  );
}

export function EstimatedEndDate({
  value,
  closedAt,
  language,
}: Readonly<{
  value: number | null;
  closedAt: number | null;
  language: string;
}>) {
  const { t } = useTranslation();
  if (value === null) return <>—</>;
  const status = closedAt === null ? deadlineStatus(value) : undefined;
  const label =
    status === "overdue" ? t("deadlineOverdue") : t("deadlineTomorrow");
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      {status === "overdue" && (
        <IconTooltip label={label} standalone>
          <CircleAlert className="size-4 text-destructive" aria-hidden="true" />
        </IconTooltip>
      )}
      {status === "tomorrow" && (
        <IconTooltip label={label} standalone>
          <TriangleAlert
            className="size-4 text-[var(--oz-warning-text)]"
            aria-hidden="true"
          />
        </IconTooltip>
      )}
      <span
        className={
          status === "overdue"
            ? "text-destructive"
            : status === "tomorrow"
              ? "text-[var(--oz-warning-text)]"
              : undefined
        }
      >
        {formatServiceDate(value, language)}
      </span>
    </span>
  );
}

export function RepairDates({
  createdAt,
  closedAt,
  estimatedEndAt,
  language,
  servicePeriod = false,
}: Readonly<{
  createdAt: number;
  closedAt: number | null;
  estimatedEndAt?: number | null;
  language: string;
  servicePeriod?: boolean;
}>) {
  const { t } = useTranslation();
  const showEstimate = estimatedEndAt !== undefined && closedAt === null;
  let estimateClass = "";
  let formattedEstimate = "—";
  if (showEstimate && estimatedEndAt != null) {
    const status = deadlineStatus(estimatedEndAt);
    if (status === "overdue") estimateClass = "text-[var(--oz-destructive)]";
    else if (status === "tomorrow")
      estimateClass = "text-[var(--oz-warning-text)]";
    formattedEstimate = formatServiceDate(estimatedEndAt, language);
  }
  let endDateLabel: "serviceEndDate" | "repairDueDate" | "repairClosedDate";
  if (servicePeriod && estimatedEndAt === undefined) {
    endDateLabel = "serviceEndDate";
  } else if (showEstimate) {
    endDateLabel = "repairDueDate";
  } else {
    endDateLabel = "repairClosedDate";
  }

  let closedDate = "—";
  if (!showEstimate && closedAt !== null) {
    closedDate = formatLocalDate(closedAt, language);
  }

  return (
    <div className="grid gap-1 text-sm">
      <span>
        {t(servicePeriod ? "serviceStartDate" : "repairCreatedDate")}:{" "}
        {formatLocalDate(createdAt, language)}
      </span>
      <span>
        {t(endDateLabel)}:{" "}
        {showEstimate ? (
          <span className={estimateClass}>{formattedEstimate}</span>
        ) : (
          closedDate
        )}
      </span>
    </div>
  );
}
