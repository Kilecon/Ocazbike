import { cn } from "@/shared/lib/cn";
import { IconTooltip } from "./IconTooltip";

const isClamped = (anchor: HTMLElement) => {
  const text = anchor.firstElementChild;
  return text !== null && text.scrollHeight > text.clientHeight;
};

export function TruncatedCellText({
  text,
  tooltip,
  className,
}: Readonly<{
  text: string;
  tooltip?: string;
  className?: string;
}>) {
  const displaySource = text.normalize("NFC").replace(/\s+/g, " ").trim();

  return (
    <IconTooltip
      label={tooltip ?? displaySource}
      className="flex min-w-0"
      shouldShow={isClamped}
    >
      <span
        className={cn(
          "line-clamp-2 min-w-0 [overflow-wrap:anywhere]",
          className,
        )}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard focus reveals the full text tooltip
        tabIndex={0} // NOSONAR
      >
        {displaySource}
      </span>
    </IconTooltip>
  );
}
