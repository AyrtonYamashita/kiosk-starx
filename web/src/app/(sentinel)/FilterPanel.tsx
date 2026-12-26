"use client";

import type { ReactNode } from "react";
import { BottomSheet, Button, Drawer } from "@/ds";
import { useMediaQuery } from "@/lib/client";
import s from "./FilterPanel.module.css";

/**
 * Painel de filtros das listas (Proto-AoVivo, Proto-Cargas): no desktop o painel lateral, no celular a folha de baixo.
 * Título com o número de filtros, campos um embaixo do outro e, no rodapé, Limpar e o botão de aplicar.
 */
export function FilterPanel({
  open,
  onOpenChange,
  count,
  onClear,
  onApply,
  applyLabel = "Aplicar",
  mobileApplyLabel,
  children,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** filtros marcados no painel (o número ao lado do título) */
  count: number;
  onClear: () => void;
  onApply: () => void;
  applyLabel?: string;
  /** no celular, ex.: "Ver 5 colaboradores" */
  mobileApplyLabel?: string;
  children: ReactNode;
}) {
  const narrow = useMediaQuery("(max-width: 767px)");
  const title = (
    <span className={s.title}>
      Filtros{count > 0 && <span className={s.count}>{count}</span>}
    </span>
  );
  const footer = (
    <>
      <Button variant="tertiary" onClick={onClear} disabled={count === 0}>
        Limpar
      </Button>
      <Button variant="primary" onClick={onApply}>
        {narrow ? (mobileApplyLabel ?? applyLabel) : applyLabel}
      </Button>
    </>
  );
  const body = (
    <form
      className={s.body}
      onSubmit={(e) => {
        e.preventDefault();
        onApply();
      }}
    >
      {children}
      {/* Enter num campo aplica */}
      <button type="submit" hidden />
    </form>
  );
  if (narrow)
    return (
      <BottomSheet open={open} onOpenChange={onOpenChange} title={title}>
        {body}
        <div className={s.sheetFoot}>{footer}</div>
      </BottomSheet>
    );
  return (
    <Drawer open={open} onOpenChange={onOpenChange} title={title} footer={footer} width={320}>
      {body}
    </Drawer>
  );
}

/** O número de filtros ativos, no botão "Filtros" das telas. */
export function FilterCount({ n }: { n: number }) {
  return n > 0 ? <span className={s.count}>{n}</span> : null;
}
