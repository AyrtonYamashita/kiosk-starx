"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { AutoHeight } from "@animate-ui/react/primitives/effects/auto-height";
import { useClientValue } from "@/lib/client";

const KEY = "starx:card:";

/**
 * Card com título que recolhe e abre (o cabeçalho inteiro é o botão). A escolha fica guardada no navegador por `id` e
 * vale para todos os aparelhos (recolher "Consumo de dados" num recolhe em todos). `aside` fica à direita do título
 * (ex.: o estado da configuração) e aparece também recolhido.
 */
export function CollapsibleCard({
  id,
  title,
  aside,
  defaultOpen = true,
  className,
  children,
}: {
  id: string;
  title: string;
  aside?: React.ReactNode;
  defaultOpen?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  // a escolha salva só existe no navegador: no servidor e na hidratação vale o padrão
  const saved = useClientValue(() => localStorage.getItem(KEY + id), null);
  const [choice, setChoice] = useState<boolean | null>(null);
  const open = choice ?? (saved === "1" ? true : saved === "0" ? false : defaultOpen);
  const bodyId = useId();
  const toggle = () => {
    localStorage.setItem(KEY + id, open ? "0" : "1");
    setChoice(!open);
  };
  return (
    <section className={`card device-card fold-card${open ? " open" : ""}${className ? ` ${className}` : ""}`} aria-label={title}>
      <div className="fold-head">
        <button type="button" className="fold-toggle" aria-expanded={open} aria-controls={bodyId} onClick={toggle}>
          <h2 className="fold-title">{title}</h2>
          <ChevronDown size={18} strokeWidth={1.75} aria-hidden className="fold-chevron" />
        </button>
        {aside && <span className="fold-aside">{aside}</span>}
      </div>
      <AutoHeight deps={[open]} style={{ overflow: "hidden" }}>
        <div id={bodyId} className="fold-body" hidden={!open}>
          {/* recolhido continua montado: o que estava sendo digitado não se perde */}
          {children}
        </div>
      </AutoHeight>
    </section>
  );
}
