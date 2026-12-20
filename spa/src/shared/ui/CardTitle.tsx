import type { ReactNode, Ref } from "react";

export function CardTitle({
  id,
  title,
  subtitle,
  headingRef,
  tabIndex,
}: Readonly<{
  id?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  headingRef?: Ref<HTMLHeadingElement>;
  tabIndex?: number;
}>) {
  return (
    <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
      <h2
        ref={headingRef}
        id={id}
        tabIndex={tabIndex}
        className="oz-card-title m-0 min-w-0 break-words text-foreground"
      >
        {title}
      </h2>
      {subtitle && <p className="m-0 text-sm text-muted">{subtitle}</p>}
    </div>
  );
}
