"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * Lista "Cargas de hoje": rola por dentro do cartão (no desktop o cartão tem a altura dos da direita) e, ao abrir uma
 * carga, traz a ativa para a vista sem mexer na rolagem da página.
 */
export function TodayList({ activeId, children }: { activeId: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    const item = box?.querySelector<HTMLElement>(".carga-today-item.active");
    if (!box || !item || box.scrollHeight <= box.clientHeight) return;
    const top = item.offsetTop - box.offsetTop;
    if (top < box.scrollTop || top + item.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top - (box.clientHeight - item.offsetHeight) / 2;
  }, [activeId]);
  return (
    <div ref={ref} className="carga-today-list">
      {children}
    </div>
  );
}
