import { useTranslation } from "react-i18next";
import { TruncatedCellText } from "@/shared/ui/TruncatedCellText";
import { formatAmount } from "../model/billingLines";
import type { BillingLineDTO } from "../types";

export function OperationLinesTable({
  lines,
}: Readonly<{ lines: BillingLineDTO[] }>) {
  const { t } = useTranslation();
  const total =
    lines.reduce((sum, line) => sum + Math.round(Number(line.total) * 100), 0) /
    100;
  return (
    <section className="flex min-h-48 flex-1 flex-col gap-4 rounded-xl bg-[var(--oz-input-surface-disabled)] px-5 py-4 md:min-h-40">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 text-base font-semibold text-foreground">
          {t("billingLines")}
        </h2>
        <p className="m-0 text-base font-semibold text-foreground">
          {t("total")} : {formatAmount(total.toFixed(2))}
        </p>
      </div>
      <section
        className="min-h-0 flex-1 overflow-auto overscroll-contain"
        aria-label={t("billingLines")}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard users must focus the scrollable region
        tabIndex={0} // NOSONAR
      >
        <table className="w-full min-w-[32rem] table-fixed border-collapse text-left [&_th]:border-b-2 [&_th]:border-control-border [&_th]:px-3 [&_th]:py-2 [&_th]:text-xs [&_th]:text-muted [&_td]:border-b [&_td]:border-border [&_td]:px-3 [&_td]:py-2 [&_td]:text-sm [&_td]:text-foreground">
          <colgroup>
            <col />
            <col className="w-24" />
            <col className="w-32" />
            <col className="w-20" />
            <col className="w-32" />
          </colgroup>
          <thead className="sticky top-0 z-10 bg-[var(--oz-input-surface-disabled)]">
            <tr>
              <th scope="col">{t("description")}</th>
              <th scope="col">{t("quantity")}</th>
              <th scope="col">{t("unitPrice")}</th>
              <th scope="col">{t("vatRate")}</th>
              <th scope="col">{t("total")}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.id}>
                <td>
                  <TruncatedCellText text={line.description} />
                </td>
                <td className="tabular-nums">{line.quantity}</td>
                <td className="tabular-nums">{formatAmount(line.unitPrice)}</td>
                <td className="tabular-nums">{line.vatRate}%</td>
                <td className="tabular-nums">{formatAmount(line.total)}</td>
              </tr>
            ))}
            {lines.length === 0 && (
              <tr>
                <td colSpan={5}>{t("noBillingLines")}</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </section>
  );
}
