"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { closeSheet } from "@/lib/sheet";

/**
 * Painel lateral à direita (desktop) ou folha de baixo (celular): <dialog> modal com título e fechar.
 * Sólido, raio 28, sombra --shadow-float (um dos poucos elementos com sombra). Esc e clique fora fecham.
 */
export function Drawer({ open, onClose, title, subtitle, children }: { open: boolean; onClose: () => void; title: string; subtitle?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) closeSheet(d);
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="drawer"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-box">
        <div className="drawer-head">
          <span className="drawer-titles">
            <h2>{title}</h2>
            {subtitle && <span className="muted small">{subtitle}</span>}
          </span>
          <button type="button" className="more-close" aria-label="Fechar" onClick={onClose}>
            <X size={20} strokeWidth={1.75} aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
