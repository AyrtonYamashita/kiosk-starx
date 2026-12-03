"use client";

import Link from "@/components/Link";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { blur, ReducedMotionConfig, scale, spring, transition as motionTransition, useTempoTransition } from "@animate-ui/react/utils/motion";
import { CircleCheck, CircleX, Info, X } from "lucide-react";
import { TriangleAlert } from "@/components/animate-ui/icons/triangle-alert";
import { useMediaQuery } from "@/lib/client";

/*
  Notificações (popups) do painel, com a regra do brand (starx-kiosk-brand/BRAND.md § Notificações):
  - quatro tipos, sempre ícone + título + mensagem + hora + fechar: Sucesso, Informativo, Alerta e Crítico;
  - duração: Sucesso e Informativo 5 s, Alerta 8 s, Crítico até fechar; barra de 4 px mostra o tempo;
    pausa ao passar o mouse ou focar;
  - no máximo 3 visíveis, o mais novo em cima; desktop no canto superior direito (24 px), celular no topo;
  - Sucesso e Informativo com role="status"; Alerta e Crítico com role="alert".
  A API (tone) é a de antes, para não mudar quem chama: ok → sucesso, blue/off → informativo, warn → alerta, danger → crítico.
*/

export type ToastTone = "ok" | "blue" | "warn" | "danger" | "off";
export interface ToastInput {
  tone: ToastTone;
  /** contexto curto (ex.: "login no SSW"), mostrado junto da hora */
  label?: string;
  title: string;
  text?: string;
  href?: string;
  actionLabel?: string;
  /**
   * Aviso com a mesma chave de um que ainda está na tela atualiza aquele (texto novo, tempo de vida renovado) em vez
   * de abrir outro. Ex.: erros de bipagem do mesmo colaborador.
   */
  key?: string;
}
type Kind = "success" | "info" | "warning" | "critical";
type Toast = ToastInput & { id: number; gen: number; at: number };

const KIND_OF: Record<ToastTone, Kind> = { ok: "success", blue: "info", off: "info", warn: "warning", danger: "critical" };
const LIFE_MS: Record<Kind, number | null> = { success: 5000, info: 5000, warning: 8000, critical: null };
const ROLE: Record<Kind, "status" | "alert"> = { success: "status", info: "status", warning: "alert", critical: "alert" };
const KIND_LABEL: Record<Kind, string> = { success: "Sucesso", info: "Informativo", warning: "Alerta", critical: "Crítico" };
const MAX = 3;

function KindIcon({ kind }: { kind: Kind }) {
  if (kind === "success") return <CircleCheck size={22} strokeWidth={1.75} aria-hidden />;
  if (kind === "info") return <Info size={22} strokeWidth={1.75} aria-hidden />;
  if (kind === "warning") return <TriangleAlert size={22} strokeWidth={1.75} animateOnView aria-hidden />;
  return <CircleX size={22} strokeWidth={1.75} aria-hidden />;
}

/** "agora", "há 2 min" (como no canvas); a hora exata fica no title. */
const when = (t: number) => {
  const m = Math.floor((Date.now() - t) / 60_000);
  return m < 1 ? "agora" : m < 60 ? `há ${m} min` : new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
};
const hhmm = (t: number) => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

type Push = (items: ToastInput | ToastInput[]) => void;
const Ctx = createContext<Push | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [held, setHeld] = useState<Set<number>>(new Set());
  const seq = useRef(0);
  // a lista atual fora do estado: decide na hora se um aviso com chave atualiza um que já está na tela
  const current = useRef<Toast[]>([]);
  // tempo de vida de cada aviso: o que falta e quando o relógio voltou a correr (pausa no hover/foco)
  const life = useRef(new Map<number, { left: number; since: number; timer: ReturnType<typeof setTimeout> | null }>());

  const dismiss = useCallback((id: number) => {
    const l = life.current.get(id);
    if (l?.timer) clearTimeout(l.timer);
    life.current.delete(id);
    current.current = current.current.filter((x) => x.id !== id);
    setToasts(current.current);
  }, []);
  const start = useCallback(
    (id: number, ms: number | null) => {
      const old = life.current.get(id);
      if (old?.timer) clearTimeout(old.timer);
      if (ms === null) return void life.current.set(id, { left: Infinity, since: Date.now(), timer: null });
      life.current.set(id, { left: ms, since: Date.now(), timer: setTimeout(() => dismiss(id), ms) });
    },
    [dismiss],
  );
  const hold = useCallback((id: number) => {
    const l = life.current.get(id);
    if (!l || !l.timer) return;
    clearTimeout(l.timer);
    life.current.set(id, { left: Math.max(0, l.left - (Date.now() - l.since)), since: Date.now(), timer: null });
    setHeld((h) => new Set(h).add(id));
  }, []);
  const resume = useCallback(
    (id: number) => {
    const l = life.current.get(id);
    setHeld((h) => {
      const n = new Set(h);
      n.delete(id);
      return n;
    });
    if (!l || l.timer || l.left === Infinity) return;
    life.current.set(id, { left: l.left, since: Date.now(), timer: setTimeout(() => dismiss(id), l.left) });
    },
    [dismiss],
  );

  const push = useCallback<Push>(
    (items) => {
      const input = Array.isArray(items) ? items : [items];
      if (!input.length) return;
      // a lista vai do mais novo (início) ao mais velho
      let next = [...current.current];
      for (const t of input) {
        const ms = LIFE_MS[KIND_OF[t.tone]];
        const same = t.key ? next.findIndex((x) => x.key === t.key) : -1;
        if (same >= 0) {
          // mesmo aviso: atualiza no lugar (mesmo id, barra reinicia), agora o mais novo da pilha
          const old = next[same];
          next.splice(same, 1);
          next.unshift({ ...t, id: old.id, gen: old.gen + 1, at: Date.now() });
          start(old.id, ms);
        } else {
          const id = ++seq.current;
          next.unshift({ ...t, id, gen: 0, at: Date.now() });
          start(id, ms);
        }
      }
      // só os 3 mais novos ficam (os de fora saem já)
      for (const t of next.slice(MAX)) {
        const l = life.current.get(t.id);
        if (l?.timer) clearTimeout(l.timer);
        life.current.delete(t.id);
      }
      next = next.slice(0, MAX);
      current.current = next;
      setToasts(next);
    },
    [start],
  );

  useEffect(() => {
    const all = life.current;
    return () => all.forEach((l) => l.timer && clearTimeout(l.timer));
  }, []);

  const enter = useTempoTransition(spring.toast);
  const leave = useTempoTransition(motionTransition.dismiss);
  const mobile = useMediaQuery("(max-width: 767.98px)");

  return (
    <Ctx.Provider value={push}>
      {children}
      <ReducedMotionConfig>
        <ol className="toasts" aria-label="Notificações">
          <AnimatePresence initial={false}>
            {toasts.map((t) => {
              const kind = KIND_OF[t.tone];
              const ms = LIFE_MS[kind];
              return (
                <motion.li
                  key={t.id}
                  role={ROLE[kind]}
                  aria-label={`${KIND_LABEL[kind]}: ${t.title}`}
                  className={`toast ${kind}${held.has(t.id) ? " held" : ""}`}
                  layout="position"
                  initial={{ opacity: 0, y: mobile ? "-100%" : -16, scale: scale.toast, filter: blur.surface }}
                  animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)", transition: enter }}
                  exit={{ opacity: 0, scale: scale.toast, filter: blur.surface, transition: leave }}
                  transition={enter}
                  style={{ originY: 0 }}
                  onPointerEnter={() => hold(t.id)}
                  onPointerLeave={() => resume(t.id)}
                  onFocus={() => hold(t.id)}
                  onBlur={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) resume(t.id);
                  }}
                >
                  <span className="toast-tile" aria-hidden>
                    <KindIcon kind={kind} />
                  </span>
                  <div className="toast-body">
                    <div className="toast-head">
                      <strong className="toast-title">{t.title}</strong>
                      <span className="toast-time" title={hhmm(t.at)} suppressHydrationWarning>
                        {t.label ? `${t.label} · ` : ""}
                        {when(t.at)}
                      </span>
                    </div>
                    {t.text && <p className="toast-text">{t.text}</p>}
                    {t.href && (
                      <div className="toast-actions">
                        <Link href={t.href} className={`button${kind === "critical" ? " danger-fill" : ""}`} onClick={() => dismiss(t.id)}>
                          {t.actionLabel ?? "Abrir"}
                        </Link>
                      </div>
                    )}
                  </div>
                  <button type="button" className="toast-close" aria-label="Fechar notificação" onClick={() => dismiss(t.id)}>
                    <X size={18} strokeWidth={1.75} aria-hidden />
                  </button>
                  {ms !== null && <span key={t.gen} className="toast-bar" style={{ animationDuration: `${ms}ms` }} aria-hidden />}
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ol>
      </ReducedMotionConfig>
    </Ctx.Provider>
  );
}

export function useToast(): Push {
  const push = useContext(Ctx);
  if (!push) throw new Error("useToast precisa do <ToastProvider>");
  return push;
}

/** "Bloquear tela: enviado para 1 aparelho. Chega..." → título "Bloquear tela", texto "Enviado para 1 aparelho. Chega..." */
export function splitMessage(message: string): { title: string; text?: string } {
  const m = /^(.{3,80}?)(?:: |\. )(.+)$/s.exec(message.trim());
  if (!m) return { title: message.trim().replace(/\.$/, "") };
  const text = m[2].trim();
  return { title: m[1], text: text.charAt(0).toUpperCase() + text.slice(1) };
}

// cada resultado de ação vira um aviso só, mesmo que o retorno apareça em dois lugares da tela
const shown = new WeakSet<object>();

/** Mostra o `ok` do resultado de uma Server Action (useActionState) como aviso, uma vez por resultado. */
export function useActionToast(state: { ok?: string } | undefined | null, label?: string) {
  const push = useToast();
  useEffect(() => {
    if (!state || typeof state.ok !== "string" || !state.ok || shown.has(state)) return;
    shown.add(state);
    push({ tone: "ok", ...(label ? { label } : {}), ...splitMessage(state.ok) });
  }, [state, label, push]);
}
