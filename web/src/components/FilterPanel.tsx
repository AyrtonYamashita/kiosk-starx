"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { AnimateIcon } from "@animate-ui/react/icons";
import { SlidersHorizontal } from "@/components/animate-ui/icons/sliders-horizontal";
import { closeSheet } from "@/lib/sheet";

/**
 * Filtros num painel sólido (desktop): o botão "Filtros" no cabeçalho da página abre uma gaveta à esquerda, ao lado do
 * menu, por cima da tabela (<dialog> modal: foco preso, Esc fecha, o foco volta ao botão). O conteúdo é um <form> GET;
 * enviar fecha a gaveta. No celular quem abre os filtros é a barra do FilterSheet, então o botão some.
 */
export function FilterPanel({ id, count, clearHref, children }: { id: string; count: number; clearHref?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const hide = () => closeSheet(ref.current);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767.98px)");
    const onChange = () => mq.matches && ref.current?.close();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return (
    <>
      <AnimateIcon animateOnHover animateOnTap asChild>
        <button
          ref={trigger}
          type="button"
          className="filter-panel-btn"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => {
            ref.current?.showModal();
            setOpen(true);
          }}
        >
          <SlidersHorizontal size={18} strokeWidth={1.75} aria-hidden />
          Filtros
          {count > 0 && (
            <span className="count-pill" aria-label={`${count} ativos`}>
              {count}
            </span>
          )}
        </button>
      </AnimateIcon>
      <dialog
        ref={ref}
        id={id}
        className="filter-panel"
        aria-labelledby={`${id}-title`}
        onCancel={(e) => {
          e.preventDefault();
          hide();
        }}
        onClose={() => {
          setOpen(false);
          trigger.current?.focus();
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) hide();
        }}
        onSubmit={() => hide()}
      >
        <div className="filter-panel-box">
          <div className="filter-panel-head">
            <h2 id={`${id}-title`}>Filtros</h2>
            <span className="spacer" />
            {clearHref && count > 0 && (
              <a href={clearHref} className="link-button strong">
                Limpar
              </a>
            )}
            <button type="button" className="more-close" aria-label="Fechar filtros" onClick={hide}>
              <X size={20} strokeWidth={1.75} aria-hidden />
            </button>
          </div>
          {children}
        </div>
      </dialog>
    </>
  );
}
