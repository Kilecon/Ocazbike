import { useTranslation } from "react-i18next";
import { formatLocalDate } from "@/shared/lib/date";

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
    const end = new Date(estimatedEndAt);
    const today = new Date();
    // The form stores the selected end day as 23:59:59 UTC.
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
    if (endDay <= todayDay) estimateClass = "text-[var(--oz-destructive)]";
    else if (endDay - todayDay === 86_400_000)
      estimateClass = "text-[var(--oz-warning-text)]";
    formattedEstimate = new Intl.DateTimeFormat(language, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "UTC",
    }).format(end);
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
