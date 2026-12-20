import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Tag } from "./Tag";

export interface ActiveFilter {
  readonly key: string;
  readonly label: string;
  readonly removeLabel: string;
  readonly onRemove: () => void;
}

function FilterTag({ filter }: Readonly<{ filter: ActiveFilter }>) {
  return (
    <Tag
      label={filter.label}
      removeLabel={filter.removeLabel}
      onRemove={filter.onRemove}
    />
  );
}

export function FilterTags({
  filters,
}: Readonly<{ filters: readonly ActiveFilter[] }>) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const [visibleCount, setVisibleCount] = useState(filters.length);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const measure = measureRef.current;
    const more = moreRef.current;
    if (!container || !measure || !more) return;

    const update = () => {
      const available = container.clientWidth;
      if (!available) return;
      const widths = Array.from(
        measure.children,
        (element) => element.getBoundingClientRect().width,
      );
      const gap =
        Number.parseFloat(window.getComputedStyle(measure).columnGap) || 0;
      const total =
        widths.reduce((sum, width) => sum + width, 0) +
        Math.max(0, widths.length - 1) * gap;
      if (total <= available) {
        setVisibleCount(filters.length);
        return;
      }
      const moreWidths = Array.from(
        more.children,
        (element) => element.getBoundingClientRect().width,
      );
      let used = 0;
      let count = 0;
      for (const [index, width] of widths.entries()) {
        used += (index ? gap : 0) + width;
        const hiddenCount = widths.length - index - 1;
        const moreWidth = moreWidths[hiddenCount - 1];
        if (moreWidth !== undefined && used + gap + moreWidth <= available) {
          count = index + 1;
        }
      }
      setVisibleCount(count);
    };

    update();
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(update);
    observer?.observe(container);
    observer?.observe(measure);
    window.addEventListener("resize", update);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [filters]);

  const visible = Math.min(visibleCount, filters.length);
  const hidden = filters.slice(visible);
  return (
    <div ref={containerRef} className="relative min-w-0 flex-1">
      <div className="flex items-center gap-2">
        {filters.slice(0, visible).map((filter) => (
          <FilterTag key={filter.key} filter={filter} />
        ))}
        {hidden.length > 0 && (
          <details className="relative shrink-0">
            <summary
              className="oz-tag cursor-pointer list-none rounded-full border border-control-border px-2 py-1 text-sm oz-focus-ring"
              aria-label={t("moreFilters", { count: hidden.length })}
            >
              +{hidden.length}
            </summary>
            <div className="absolute top-full right-0 z-30 mt-1 flex max-h-52 min-w-48 flex-col items-start gap-2 overflow-auto rounded-md border border-border bg-surface p-2 shadow-lg">
              {hidden.map((filter) => (
                <FilterTag key={filter.key} filter={filter} />
              ))}
            </div>
          </details>
        )}
      </div>
      <div
        className="pointer-events-none invisible absolute top-0 left-0 flex w-max gap-2"
        aria-hidden="true"
        inert
      >
        <div ref={measureRef} className="flex w-max gap-2">
          {filters.map((filter) => (
            <FilterTag key={filter.key} filter={filter} />
          ))}
        </div>
        <div ref={moreRef} className="flex">
          {filters.map((filter, index) => (
            <span
              key={filter.key}
              className="rounded-full border px-2 py-1 text-sm"
            >
              +{index + 1}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
