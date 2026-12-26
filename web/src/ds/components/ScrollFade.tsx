"use client";

import clsx from "clsx";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "../icons/Icon";
import s from "./ScrollFade.module.css";

/**
 * Área com rolagem sem barra: o conteúdo some num fade na borda que ainda tem o que mostrar, com um indicador
 * centralizado (embaixo quando há mais para baixo; em cima depois de descer). Clicar no indicador rola uma tela.
 * A rolagem continua pela roda, toque e teclado; o indicador é só reforço visual (fica fora da ordem do Tab).
 */
export function ScrollFade({
  className,
  contentClassName,
  children,
}: {
  /** a caixa que rola (precisa de altura limitada: min-height 0 num flex, ou max-height) */
  className?: string;
  /** o conteúdo dentro dela (gap, padding) */
  contentClassName?: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ top: false, bottom: false });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const top = el.scrollTop > 2;
        const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
        setEdge((e) =>
          e.top === top && e.bottom === bottom ? e : { top, bottom },
        );
      });
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    if (inner.current) ro.observe(inner.current);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, []);

  const page = (dir: 1 | -1) =>
    box.current?.scrollBy({
      top: dir * box.current.clientHeight * 0.8,
      behavior: "smooth",
    });

  return (
    <div className={s.wrap}>
      <div
        ref={box}
        className={clsx(
          s.box,
          edge.top && s.fadeTop,
          edge.bottom && s.fadeBottom,
          className,
        )}
      >
        <div ref={inner} className={contentClassName}>
          {children}
        </div>
      </div>
      <button
        type="button"
        tabIndex={-1}
        aria-hidden
        className={clsx(s.cue, s.cueTop)}
        data-show={edge.top || undefined}
        onClick={() => page(-1)}
      >
        <Icon name="seta-cima" size={16} />
      </button>
      <button
        type="button"
        tabIndex={-1}
        aria-hidden
        className={clsx(s.cue, s.cueBottom)}
        data-show={edge.bottom || undefined}
        onClick={() => page(1)}
      >
        <Icon name="seta-baixo" size={16} />
      </button>
    </div>
  );
}
