"use client";

import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";

/**
 * Situação no celular (canvas "Mobile-cargas"): um seletor "Situação: Todas" no lugar dos chips. Cada opção é a
 * mesma URL do chip correspondente; trocar a opção navega para ela.
 */
export function SituacaoSelect({ options }: { options: { label: string; href: string; on: boolean }[] }) {
  const router = useRouter();
  const current = options.find((o) => o.on) ?? options[0];
  return (
    <label className="situacao-select">
      <span className="situacao-select-text" aria-hidden>
        <span className="situacao-select-k">Situação:</span>
        <span className="situacao-select-v">{current.label}</span>
      </span>
      <select aria-label="Situação" value={current.href} onChange={(e) => router.push(e.target.value)}>
        {options.map((o) => (
          <option key={o.href} value={o.href}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown size={18} strokeWidth={1.75} aria-hidden />
    </label>
  );
}
