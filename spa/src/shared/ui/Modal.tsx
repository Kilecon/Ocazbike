import { X } from "lucide-react";
import {
  type ComponentProps,
  type ReactNode,
  type Ref,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/shared/lib/cn";
import { Button } from "./Button";
import { CardTitle } from "./CardTitle";

const modalWidths = {
  md: "w-[min(48rem,calc(100vw-2rem))]",
  lg: "w-[min(72.8125rem,calc(100vw-2rem))]",
  xl: "w-[min(106.1875rem,calc(100vw-2rem))]",
} as const;

export function Modal({
  ref,
  size = "md",
  scrollable = true,
  className,
  children,
  ...props
}: Readonly<
  Omit<ComponentProps<"dialog">, "ref" | "open"> & {
    ref?: Ref<HTMLDialogElement>;
    size?: keyof typeof modalWidths;
    scrollable?: boolean;
  }
>) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useImperativeHandle(ref, () => dialogRef.current as HTMLDialogElement, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={cn(
        "oz-card fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] max-w-none p-0 text-foreground shadow-xl backdrop:bg-black/50",
        modalWidths[size],
        scrollable ? "overflow-y-auto" : "overflow-hidden",
        className,
      )}
      {...props}
    >
      {children}
    </dialog>
  );
}

export function ModalHeader({
  titleId,
  title,
  subtitle,
  onClose,
  closeDisabled,
  bordered = false,
  className,
}: Readonly<{
  titleId: string;
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  closeDisabled?: boolean;
  bordered?: boolean;
  className?: string;
}>) {
  const { t } = useTranslation();
  return (
    <header
      className={cn(
        "flex items-start justify-between gap-4",
        bordered && "items-center border-b border-border p-5",
        className,
      )}
    >
      <CardTitle id={titleId} title={title} subtitle={subtitle} />
      <Button
        type="button"
        size="icon"
        variant="ghost"
        aria-label={t("modalClose")}
        disabled={closeDisabled}
        className="shrink-0"
        onClick={onClose}
      >
        <X size="1.125rem" aria-hidden="true" />
      </Button>
    </header>
  );
}

export function RequiredFieldsNotice() {
  const { t } = useTranslation();
  return <p className="m-0 text-xs text-muted">{t("requiredFieldsLegend")}</p>;
}

export function ModalFooter({
  children,
  className,
  legend = true,
  bordered = false,
}: Readonly<{
  children: ReactNode;
  className?: string;
  legend?: boolean;
  bordered?: boolean;
}>) {
  return (
    <footer
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-5 gap-y-3",
        bordered && "border-t border-border p-5",
        className,
      )}
    >
      {legend ? <RequiredFieldsNotice /> : <span />}
      <div className="ml-auto flex flex-wrap justify-end gap-5 max-[35rem]:w-full max-[35rem]:flex-col [&>button]:max-[35rem]:whitespace-normal">
        {children}
      </div>
    </footer>
  );
}
