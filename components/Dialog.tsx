"use client";
import { useEffect, useRef } from "react";

export function Dialog({ title, className = "", onClose, children }: { title: string; className?: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref} className={`dialog ${className}`} aria-label={title}
      onClose={onClose}
      onMouseDown={(e) => { if (e.target === ref.current) ref.current?.close(); }}
    >
      <div className="dialog-in">
        <header>
          <h2>{title}</h2>
          <button type="button" className="quiet" onClick={() => ref.current?.close()}>Cerrar</button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
