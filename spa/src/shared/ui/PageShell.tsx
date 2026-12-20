import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

export function PageShell({
  labelledBy,
  children,
}: Readonly<{
  labelledBy: string;
  children: ReactNode;
}>) {
  return (
    <main
      className="min-h-screen min-w-0 flex-1 p-[clamp(1.5rem,4vw,3.5rem)] max-[45rem]:min-h-0 max-[45rem]:px-4 max-[45rem]:pt-6 max-[45rem]:pb-10 oz-focus-scope"
      aria-labelledby={labelledBy}
    >
      {children}
    </main>
  );
}

export function PageHeader({
  titleId,
  kicker,
  title,
  intro,
  actions,
  wideIntro = false,
}: Readonly<{
  titleId: string;
  kicker: ReactNode;
  title: ReactNode;
  intro: ReactNode;
  actions?: ReactNode;
  /** Lets the intro run across the page instead of a readable column. */
  wideIntro?: boolean;
}>) {
  return (
    <header className="mx-auto mb-6">
      <span className="text-[0.72rem] font-bold text-muted">{kicker}</span>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-4">
        <h1
          className="m-0 font-[var(--font-display)] text-2xl leading-[1.2] font-bold text-foreground"
          id={titleId}
        >
          {title}
        </h1>
        {actions}
      </div>
      <p
        className={cn(
          "mt-1 mb-0 leading-6 text-muted",
          wideIntro ? "max-w-[62rem]" : "max-w-[38.75rem]",
        )}
      >
        {intro}
      </p>
    </header>
  );
}
