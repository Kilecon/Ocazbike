import { Link } from "@tanstack/react-router";
import { FileText, FileX } from "lucide-react";
import { IconTooltip } from "@/shared/ui/IconTooltip";
import { SECTION_BY_TYPE } from "./sections";
import type { BillingDocumentType, BillingSnapshotDTO } from "./types";

export function OperationDocuments({
  operationId,
  snapshots,
  labels,
  kinds = ["quote", "invoice"],
  showLabels = false,
  type = "repair",
}: Readonly<{
  operationId: number;
  type?: BillingDocumentType;
  showLabels?: boolean;
  snapshots: Pick<BillingSnapshotDTO, "kind">[];
  kinds?: readonly BillingSnapshotDTO["kind"][];
  labels: Record<
    "quote" | "invoice" | "missingQuote" | "missingInvoice",
    string
  >;
}>) {
  return (
    <div className="flex items-center gap-3">
      {kinds.map((kind) => {
        const available = snapshots.some((snapshot) => snapshot.kind === kind);
        const missingLabels = {
          quote: labels.missingQuote,
          invoice: labels.missingInvoice,
        };
        const label = available ? labels[kind] : missingLabels[kind];
        const icon = available ? (
          <FileText size="1.3125rem" aria-hidden="true" />
        ) : (
          <FileX size="1.3125rem" aria-hidden="true" />
        );
        if (!available) {
          return (
            <IconTooltip key={kind} label={label} standalone>
              <span className="inline-flex size-10 items-center justify-center text-muted">
                {icon}
              </span>
            </IconTooltip>
          );
        }
        return (
          <IconTooltip key={kind} label={label}>
            <Link
              to="/admin/$section/$operationId/documents/$kind"
              params={{ section: SECTION_BY_TYPE[type], operationId, kind }}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={label}
              className={
                showLabels
                  ? "inline-flex items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-primary-text hover:bg-surface-muted active:bg-surface-pressed"
                  : "inline-flex size-10 items-center justify-center rounded-md text-primary-text hover:bg-surface-muted active:bg-surface-pressed"
              }
            >
              {icon}
              {showLabels && <span>{label}</span>}
            </Link>
          </IconTooltip>
        );
      })}
    </div>
  );
}
