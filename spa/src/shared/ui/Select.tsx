import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/cn";

export function Select({
  className,
  containerClassName,
  children,
  ...props
}: ComponentProps<"select"> & { containerClassName?: string }) {
  return (
    <span className={cn("relative grid min-w-0 w-full", containerClassName)}>
      <select
        className={cn(
          "oz-input w-full appearance-none py-2 pr-10 pl-2 font-normal text-foreground",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <span className="pointer-events-none absolute top-0 right-1 grid h-full w-8 place-items-center text-foreground">
        <ChevronDown className="size-5" aria-hidden="true" />
      </span>
    </span>
  );
}
