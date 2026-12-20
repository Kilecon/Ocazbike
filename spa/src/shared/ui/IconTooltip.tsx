import { type ReactNode, useId, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/shared/lib/cn";

/**
 * Names an icon on hover and keyboard focus, repeating its legend entry.
 * Interactive children keep their own accessible name; a standalone icon is
 * made focusable and named with `label` (set `standalone`).
 */
export function IconTooltip({
  label,
  children,
  standalone = false,
  className,
  shouldShow,
}: Readonly<{
  label: string;
  children: ReactNode;
  standalone?: boolean;
  className?: string;
  shouldShow?: (anchor: HTMLElement) => boolean;
}>) {
  const id = useId();
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);

  const show = (element: HTMLElement) => {
    if (shouldShow && !shouldShow(element)) return;
    const bounds = element.getBoundingClientRect();
    setAnchor({ x: bounds.left + bounds.width / 2, y: bounds.top });
  };
  const hide = () => setAnchor(null);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the wrapper only relays hover/focus of its children to show the tooltip
    <span // NOSONAR
      className={cn("inline-flex", className)}
      role="presentation"
      {...(standalone && { role: "img", "aria-label": label, tabIndex: 0 })}
      aria-describedby={anchor ? id : undefined}
      onMouseEnter={(event) => show(event.currentTarget)}
      onMouseLeave={hide}
      onFocus={(event) => show(event.currentTarget)}
      onBlur={hide}
      onKeyDown={(event) => {
        if (event.key === "Escape") hide();
      }}
    >
      {children}
      {anchor &&
        createPortal(
          <span
            id={id}
            role="tooltip"
            className="pointer-events-none fixed z-[100] w-max max-w-80 whitespace-pre-line -translate-x-1/2 [overflow-wrap:anywhere] -translate-y-full rounded-md bg-foreground px-2 py-1 text-xs font-medium leading-4 text-surface shadow-md"
            style={{ left: anchor.x, top: anchor.y - 6 }}
          >
            {label}
          </span>,
          document.body,
        )}
    </span>
  );
}
