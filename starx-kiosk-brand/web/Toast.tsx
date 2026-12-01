"use client";

import { CircleCheck, CircleX, Info, TriangleAlert, X } from "lucide-react"; // troque pelos equivalentes do Animate UI, conforme a tabela de ícones do BRAND.md
import type { ReactNode } from "react";

/**
 * Popup de notificação (toast) do Starx Kiosk. Só a parte visual: o motor (fila, timer, posição)
 * pode ser o que o painel já usa (ex.: sonner com toast.custom) ou um provider próprio.
 * Regras no BRAND.md, seção "Notificações".
 */
export type ToastKind = "success" | "info" | "warning" | "critical";

const KIND = {
  success: { color: "var(--icon-good)", tint: "var(--good-tint)", Icon: CircleCheck, role: "status" as const },
  info: { color: "var(--icon-info)", tint: "var(--info-tint)", Icon: Info, role: "status" as const },
  warning: { color: "var(--icon-warn)", tint: "var(--warn-tint)", Icon: TriangleAlert, role: "alert" as const },
  critical: { color: "var(--icon-bad)", tint: "var(--bad-tint)", Icon: CircleX, role: "alert" as const },
};

export type ToastAction = { label: string; onClick: () => void };

export function Toast({
  kind,
  title,
  message,
  time = "agora",
  actions,
  progress, // 0 a 100: o que ainda falta do tempo. Omitir no crítico (fica até fechar).
  onClose,
}: {
  kind: ToastKind;
  title: string;
  message: ReactNode;
  time?: string;
  actions?: ToastAction[]; // no máximo 2; no crítico a primeira vira botão vermelho
  progress?: number;
  onClose: () => void;
}) {
  const { color, tint, Icon, role } = KIND[kind];
  return (
    <div
      role={role}
      className="relative flex w-full max-w-[440px] items-start gap-3 overflow-hidden rounded-[var(--radius-card)] border bg-[var(--surface)] p-[var(--card-pad)] shadow-[var(--shadow-float)]"
      style={{ borderColor: color }}
    >
      <span
        className="flex size-10 flex-none items-center justify-center rounded-[var(--radius-field)]"
        style={{ background: tint, color }}
      >
        <Icon className="size-[22px]" aria-hidden />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-[family-name:var(--font-display)] text-base font-bold text-[var(--ink)]">{title}</span>
          <span className="whitespace-nowrap text-xs text-[var(--soft)]">{time}</span>
        </div>
        <div className="text-sm leading-5 text-[var(--mid)]">{message}</div>
        {actions?.length ? (
          <div className="mt-2 flex gap-2">
            {actions.slice(0, 2).map((a, i) => {
              const filled = kind === "critical" && i === 0;
              return (
                <button
                  key={a.label}
                  type="button"
                  onClick={a.onClick}
                  className="h-10 rounded-[var(--radius-field)] px-3.5 text-sm font-medium max-md:h-11"
                  style={
                    filled
                      ? { background: color, color: "var(--on-blue)", fontWeight: 600 }
                      : { background: "var(--canvas)", border: "1px solid var(--muted)", color: "var(--ink)" }
                  }
                >
                  {a.label}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
      <button
        type="button"
        aria-label="Fechar notificação"
        onClick={onClose}
        className="-mr-2.5 -mt-2.5 flex size-11 flex-none items-center justify-center text-[var(--soft)]"
      >
        <X className="size-[18px]" aria-hidden />
      </button>
      {progress != null ? (
        <div
          aria-hidden
          className="absolute bottom-0 left-0 h-1 opacity-55"
          style={{ width: `${progress}%`, background: color }}
        />
      ) : null}
    </div>
  );
}
