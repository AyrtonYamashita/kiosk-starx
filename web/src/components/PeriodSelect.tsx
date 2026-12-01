"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Calendar } from "lucide-react";
import { TZ } from "@/lib/format";

const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
const minus = (n: number) => day(new Date(Date.now() - n * 86_400_000));

/** Período rápido no cabeçalho (Hoje, Hoje e ontem, 7 dias, 30 dias): escreve from/to na URL, como os filtros. */
export function PeriodSelect() {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const today = minus(0);
  const presets = [
    { key: "1", label: "Hoje", from: today },
    { key: "2", label: "Hoje e ontem", from: minus(1) },
    { key: "7", label: "Últimos 7 dias", from: minus(6) },
    { key: "30", label: "Últimos 30 dias", from: minus(29) },
  ];
  const from = sp.get("from");
  const to = sp.get("to");
  const current = !from && !to ? "" : presets.find((p) => p.from === from && (!to || to === today))?.key ?? "custom";
  return (
    <label className="period-select">
      <Calendar size={18} strokeWidth={1.75} aria-hidden />
      <select
        aria-label="Período"
        value={current}
        onChange={(e) => {
          const p = new URLSearchParams(sp.toString());
          p.delete("before");
          const preset = presets.find((x) => x.key === e.target.value);
          if (preset) {
            p.set("from", preset.from);
            p.set("to", today);
          } else {
            p.delete("from");
            p.delete("to");
          }
          router.push(`${path}?${p.toString()}`);
        }}
      >
        <option value="">Todo o período</option>
        {presets.map((p) => (
          <option key={p.key} value={p.key}>
            {p.label}
          </option>
        ))}
        {current === "custom" && <option value="custom">Personalizado</option>}
      </select>
    </label>
  );
}
