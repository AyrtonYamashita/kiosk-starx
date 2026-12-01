"use client";

import { useTheme } from "next-themes";
import { useHydrated } from "@/lib/client";
import { Monitor, Moon, Sun } from "lucide-react";

const OPTIONS = [
  { value: "light", label: "Claro", Icon: Sun },
  { value: "dark", label: "Escuro", Icon: Moon },
  { value: "system", label: "Sistema", Icon: Monitor },
] as const;

/** Aparência do painel (fica em Conta): claro, escuro ou seguir o sistema. Vale para este navegador. */
export function ThemePicker() {
  const { theme, setTheme } = useTheme();
  const current = useHydrated() ? (theme ?? "system") : null;
  return (
    <div className="theme-picker" role="radiogroup" aria-label="Aparência do painel">
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={current === o.value}
          className={current === o.value ? "on" : undefined}
          onClick={() => setTheme(o.value)}
        >
          <o.Icon size={18} strokeWidth={1.75} aria-hidden /> {o.label}
        </button>
      ))}
    </div>
  );
}
