"use client";

import { useState } from "react";

/**
 * Seções da tela de Usuários. Desktop: todas, uma embaixo da outra (as abas nem aparecem).
 * Celular: abas sublinhadas (Usuários, Bloqueios, Sessões, Auditoria) e só a seção escolhida.
 */
export function UsersTabs({ tabs }: { tabs: { id: string; label: string; content: React.ReactNode }[] }) {
  const [current, setCurrent] = useState(tabs[0]?.id);
  return (
    <>
      <div className="seg-tabs" role="tablist" aria-label="Seções">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={current === t.id}
            aria-controls={`panel-${t.id}`}
            className={current === t.id ? "on" : undefined}
            onClick={() => setCurrent(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} id={`panel-${t.id}`} className="tab-section" data-active={current === t.id} role="tabpanel" aria-labelledby={`tab-${t.id}`}>
          {t.content}
        </div>
      ))}
    </>
  );
}
