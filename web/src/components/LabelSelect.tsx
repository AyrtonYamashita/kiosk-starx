"use client";

import { ChevronDown } from "lucide-react";

/**
 * Seletor do celular com rótulo na frente ("Situação: Todas 81", canvas "Mobile-cargas" e "Mobile-acompanhamento"):
 * o texto visível é desenhado por cima de um <select> nativo transparente, que continua cuidando do teclado e do leitor.
 */
export function LabelSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string; count?: number }[];
  onChange: (value: string) => void;
}) {
  const current = options.find((o) => o.value === value) ?? options[0];
  return (
    <label className="situacao-select">
      <span className="situacao-select-text" aria-hidden>
        <span className="situacao-select-k">{label}:</span>
        <span className="situacao-select-v">{current?.label}</span>
        {current?.count !== undefined && <span className="situacao-select-k">{current.count}</span>}
      </span>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.count !== undefined ? `${o.label} (${o.count})` : o.label}
          </option>
        ))}
      </select>
      <ChevronDown size={18} strokeWidth={1.75} aria-hidden />
    </label>
  );
}
