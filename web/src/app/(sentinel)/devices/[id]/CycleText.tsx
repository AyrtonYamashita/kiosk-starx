"use client";

import { useEffect, useState } from "react";
import s from "./device.module.css";

const EVERY_MS = 3000;
/** o que sai fica até o fim da animação de saída (240 ms). Por tempo, não pelo fim da animação: com movimento
 * reduzido o design system desliga as animações e o fim nunca chegaria. */
const OUT_MS = 260;

/**
 * Vários valores no mesmo lugar (os IMEIs de um celular com dois chips), um de cada vez: troca a cada 3 s, com o
 * atual subindo e o próximo entrando por baixo, e "1/2" ao lado dizendo qual está à vista. Para com o mouse em cima
 * (para ler e copiar). O leitor de tela recebe todos de uma vez, sem a troca. Com movimento reduzido, troca sem animar.
 */
export function CycleText({ items }: { items: string[] }) {
  // prev: o que está saindo (some no fim da animação)
  const [{ i, prev }, setAt] = useState<{ i: number; prev: number | null }>({ i: 0, prev: null });
  const [paused, setPaused] = useState(false);
  const n = items.length;

  useEffect(() => {
    if (n < 2 || paused) return;
    const t = setInterval(() => {
      setAt((a) => ({ i: (a.i + 1) % n, prev: a.i }));
    }, EVERY_MS);
    return () => clearInterval(t);
  }, [n, paused]);

  useEffect(() => {
    if (prev === null) return;
    const t = setTimeout(() => setAt((a) => ({ ...a, prev: null })), OUT_MS);
    return () => clearTimeout(t);
  }, [prev, i]);

  if (n < 2) return <>{items[0] ?? "—"}</>;

  return (
    <span className={s.cycle} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <span className={s.srOnly}>{items.join(", ")}</span>
      <span className={s.cycleBox} aria-hidden="true">
        {prev !== null && (
          <span key={`o${prev}-${i}`} className={`${s.cycleItem} ${s.cycleOut}`}>
            {items[prev]}
          </span>
        )}
        <span key={`i${i}`} className={`${s.cycleItem} ${prev !== null ? s.cycleIn : ""}`}>
          {items[i]}
        </span>
      </span>
      <span className={s.cycleCount} aria-hidden="true">
        {i + 1}/{n}
      </span>
    </span>
  );
}
