"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X, AlertTriangle } from "lucide-react";

type AcademyOverlayProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  variant?: "dialog" | "drawer";
  size?: "sm" | "md" | "lg";
};

export function AcademyOverlay({
  open, onClose, title, description, children, variant = "dialog", size = "md",
}: AcademyOverlayProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const panel = panelRef.current;
    const focusTarget = panel?.querySelector<HTMLElement>(
      "button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])",
    );
    (focusTarget ?? panel)?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
      }
      if (event.key !== "Tab" || !panel) return;
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(
        "button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])",
      )).filter(element => element.getAttribute("aria-hidden") !== "true");
      if (!focusable.length) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previous?.focus();
    };
  }, [open]);

  if (!open) return null;

  const width = size === "sm" ? "max-w-md" : size === "lg" ? "max-w-3xl" : "max-w-xl";
  const surface = variant === "drawer"
    ? "ml-auto h-full w-full max-w-[min(100%,560px)] rounded-l-2xl"
    : `max-h-[min(88vh,900px)] w-full ${width} rounded-2xl`;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-stretch justify-center bg-[#101114]/55 p-0 backdrop-blur-[3px] sm:items-center sm:p-5"
      onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={`relative flex min-h-0 flex-col overflow-hidden border border-[#e7dfd0] bg-[#fffefa] shadow-[0_28px_90px_rgba(0,0,0,.28)] outline-none ${surface} ${variant === "drawer" ? "animate-in slide-in-from-right duration-200" : "animate-in fade-in zoom-in-95 duration-150"}`}
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-[#eee8dc] bg-gradient-to-r from-[#fbf8f0] to-white px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-bold tracking-tight text-[#282720]">{title}</h2>
            {description && <p id={descriptionId} className="mt-1 max-w-xl text-xs leading-5 text-[#777267]">{description}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[#e9e3d8] bg-white text-[#6e685d] transition hover:bg-[#f5f1e8]">
            <X size={17}/>
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6">{children}</div>
      </section>
    </div>
  );
}

type AcademyConfirmDialogProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  busy?: boolean;
  tone?: "danger" | "neutral";
};

export function AcademyConfirmDialog({
  open, onClose, onConfirm, title, description, confirmLabel = "Confirm",
  busy = false, tone = "neutral",
}: AcademyConfirmDialogProps) {
  return (
    <AcademyOverlay open={open} onClose={onClose} title={title} size="sm">
      <div className="flex gap-3">
        <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tone === "danger" ? "bg-[#faece9] text-[#a44739]" : "bg-[#f4efe3] text-[#8b6b35]"}`}>
          <AlertTriangle size={19}/>
        </div>
        <p className="text-xs leading-6 text-[#69645a]">{description}</p>
      </div>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} disabled={busy} className="rounded-lg border border-[#e5dfd3] bg-white px-4 py-2.5 text-xs font-semibold text-[#625d53] disabled:opacity-50">Cancel</button>
        <button type="button" onClick={onConfirm} disabled={busy} className={`rounded-lg px-4 py-2.5 text-xs font-bold disabled:cursor-wait disabled:opacity-50 ${tone === "danger" ? "bg-[#9e4438] text-white hover:bg-[#87392f]" : "bg-[#292a25] text-white hover:bg-[#414239]"}`}>
          {busy ? "Please wait…" : confirmLabel}
        </button>
      </div>
    </AcademyOverlay>
  );
}
