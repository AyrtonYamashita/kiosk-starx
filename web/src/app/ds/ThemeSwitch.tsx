"use client";

import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import s from "./catalog.module.css";

const OPTIONS = [
  ["light", "Claro"],
  ["dark", "Escuro"],
  ["system", "Sistema"],
] as const;

const subscribe = () => () => {};

/** Só para o catálogo: troca o tema da página (o componente segmentado de verdade vem na fase 2). */
export function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  return (
    <div role="radiogroup" aria-label="Tema da página" className={s.switch}>
      {OPTIONS.map(([value, label]) => (
        <button key={value} type="button" role="radio" aria-checked={mounted && theme === value} className={s.switchItem} onClick={() => setTheme(value)}>
          {label}
        </button>
      ))}
    </div>
  );
}
