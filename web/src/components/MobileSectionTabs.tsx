"use client";

import { useState } from "react";

/**
 * Abas só do celular (canvas Mobile-*): no desktop tudo aparece; abaixo de 768 px só as seções marcadas com
 * data-tab igual à aba escolhida. As seções ficam onde estão no layout (filhos com data-tab, em qualquer nível).
 */
export function MobileSectionTabs({ tabs, className, children }: { tabs: { id: string; label: string }[]; className?: string; children: React.ReactNode }) {
  const [current, setCurrent] = useState(tabs[0]?.id ?? "");
  return (
    <>
      <div className="seg-tabs" role="tablist" aria-label="Seções">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={current === t.id} className={current === t.id ? "on" : undefined} onClick={() => setCurrent(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <div className={`mobile-tabbed${className ? ` ${className}` : ""}`} data-current={current}>
        {children}
      </div>
    </>
  );
}
