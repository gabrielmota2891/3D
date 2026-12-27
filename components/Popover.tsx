"use client";
import { useId, useRef, useState } from "react";

/** Botón con panel flotante. La API nativa aporta Esc, clic fuera y devolución del foco. */
export function Popover({ label, trigger, className, children, disabled }: {
  label: string;
  trigger: React.ReactNode;
  className?: string;
  disabled?: boolean;
  children: (close: () => void) => React.ReactNode;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const place = () => {
    const b = button.current?.getBoundingClientRect();
    const p = panel.current;
    if (!b || !p) return;
    const w = p.offsetWidth;
    const h = p.offsetHeight;
    const below = b.bottom + 8;
    p.style.left = `${Math.max(12, Math.min(b.left, innerWidth - w - 12))}px`;
    p.style.top = `${below + h > innerHeight - 12 ? Math.max(12, Math.min(b.top - h - 8, innerHeight - h - 12)) : below}px`;
  };

  return (
    <>
      <button ref={button} type="button" className={className} popoverTarget={id} aria-label={label} aria-expanded={open} disabled={disabled}>
        {trigger}
      </button>
      <div
        ref={panel} id={id} popover="auto" className="popover" role="dialog" aria-label={label}
        onToggle={(e) => {
          const now = e.newState === "open";
          setOpen(now);
          if (now) requestAnimationFrame(() => {
            place();
            panel.current?.querySelector<HTMLElement>("[data-autofocus],[aria-pressed=true]")?.focus();
          });
        }}
      >
        {open && children(() => panel.current?.hidePopover())}
      </div>
    </>
  );
}
