"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

import { cn } from "@/lib/utils";

interface OverlayProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: "md" | "lg" | "xl" | "2xl";
  children: React.ReactNode;
  footer?: React.ReactNode;
}

function useOverlay(open: boolean, onClose: () => void) {
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus();
    };
  }, [open, onClose]);
  return panelRef;
}

function Overlay({
  open,
  onClose,
  title,
  description,
  size = "md",
  children,
  footer,
  variant,
}: OverlayProps & { variant: "dialog" | "drawer" }) {
  const panelRef = useOverlay(open, onClose);
  const titleId = useId();
  if (!open) return null;

  const dialogWidth =
    size === "2xl"
      ? "max-w-4xl"
      : size === "xl"
        ? "max-w-2xl"
        : size === "lg"
          ? "max-w-xl"
          : "max-w-md";

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 flex",
        variant === "dialog" ? "items-center justify-center p-4 sm:p-6" : "justify-end p-2 sm:p-3",
      )}
    >
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-[3px] transition-opacity"
        onClick={onClose}
        aria-hidden
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          "relative flex flex-col overflow-hidden border border-border/90 bg-card text-foreground ring-1 ring-inset ring-white/[0.05] shadow-[0_24px_64px_-12px_rgba(0,0,0,0.72)] focus:outline-none",
          variant === "dialog"
            ? `max-h-[88vh] w-full ${dialogWidth} rounded-xl`
            : "h-full w-full max-w-xl rounded-xl",
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border/80 px-6 py-4">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="truncate text-[15px] font-bold tracking-tight text-foreground"
            >
              {title}
            </h2>
            {description ? (
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 -mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border/80 bg-surface/40 px-6 py-3.5">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function Dialog(props: OverlayProps) {
  return <Overlay {...props} variant="dialog" />;
}

export function Drawer(props: OverlayProps) {
  return <Overlay {...props} variant="drawer" />;
}
