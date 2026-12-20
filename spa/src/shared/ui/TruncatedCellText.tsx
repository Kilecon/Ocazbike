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
        tabIndex={0}
      >
        {displaySource}
      </span>
    </IconTooltip>
  );
}
