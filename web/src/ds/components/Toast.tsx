"use client";

import clsx from "clsx";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Icon, type IconName } from "../icons/Icon";
import { Loader } from "../brand/Brand";
import { Button } from "./Button";
import s from "./Toast.module.css";

export type ToastTone = "success" | "info" | "warning" | "danger";

export type ToastInput = {
  tone?: ToastTone;
  title: ReactNode;
  message?: ReactNode;
  /** uma ação (atalho para actions com um botão) */
  action?: ToastAction;
  /** até 2 botões embaixo do texto: o primeiro é o principal ("Abrir aparelho"), o segundo o secundário ("Dispensar") */
  actions?: ToastAction[];
  /** fica até fechar (crítico, ou em andamento) */
  persistent?: boolean;
  /** em andamento: loader no lugar do ícone; fica até update/dismiss */
  loading?: boolean;
};

export type ToastAction = { label: string; onClick: () => void };

type Item = ToastInput & { id: number; at: number; leaving?: boolean };

type Api = {
  show: (t: ToastInput) => number;
  update: (id: number, t: Partial<ToastInput>) => void;
  dismiss: (id: number) => void;
};

const ToastContext = createContext<Api | null>(null);

const MAX = 3;
const LIFE: Record<ToastTone, number | null> = {
  success: 5000,
  info: 5000,
  warning: 8000,
  danger: null,
};
const ICON: Record<ToastTone, IconName> = {
  success: "sucesso",
  info: "info",
  warning: "alerta",
  danger: "erro",
};

/** Notificações na tela: 5 s (sucesso, informação), 8 s (alerta), crítico fica. Até 3; as outras esperam a vez.
 * Passar o mouse, focar ou segurar o dedo no aviso pausa o tempo (e a barra). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);
  const seq = useRef(0);

  const dismiss = useCallback((id: number) => {
    setItems((list) =>
      list.map((t) => (t.id === id ? { ...t, leaving: true } : t)),
    );
    window.setTimeout(
      () => setItems((list) => list.filter((t) => t.id !== id)),
      160,
    );
  }, []);
  const show = useCallback((t: ToastInput) => {
    const id = ++seq.current;
    setItems((list) => [...list, { ...t, id, at: Date.now() }]);
    return id;
  }, []);
  const update = useCallback((id: number, t: Partial<ToastInput>) => {
    setItems((list) => list.map((x) => (x.id === id ? { ...x, ...t } : x)));
  }, []);
  const api = useMemo(
    () => ({ show, update, dismiss }),
    [show, update, dismiss],
  );

  const visible = items.slice(0, MAX);
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className={s.region} aria-label="Notificações" role="region">
        {visible.map((t) => (
          <ToastView key={t.id} item={t} dismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastView({
  item,
  dismiss,
}: {
  item: Item;
  dismiss: (id: number) => void;
}) {
  const { id } = item;
  const onClose = useCallback(() => dismiss(id), [dismiss, id]);
  const tone = item.tone ?? "info";
  const life = item.persistent || item.loading ? null : LIFE[tone];
  const timer = useRef<number | undefined>(undefined);
  const left = useRef(life ?? 0);
  const started = useRef(0);
  const [paused, setPaused] = useState(false);
  const since = useSince(item.at);

  const start = useCallback(() => {
    if (life == null || timer.current !== undefined) return;
    setPaused(false);
    started.current = Date.now();
    timer.current = window.setTimeout(onClose, left.current);
  }, [life, onClose]);
  const pause = useCallback(() => {
    if (life == null || timer.current === undefined) return;
    window.clearTimeout(timer.current);
    timer.current = undefined;
    left.current -= Date.now() - started.current;
    setPaused(true);
  }, [life]);

  useEffect(() => {
    left.current = life ?? 0;
    started.current = Date.now();
    if (life != null) timer.current = window.setTimeout(onClose, life);
    return () => window.clearTimeout(timer.current);
  }, [life, onClose]);

  const actions = (item.actions ?? (item.action ? [item.action] : [])).slice(0, 2);
  const urgent = tone === "danger" || tone === "warning";
  // "Avisos para leitores de tela" desligado em Minha conta: o aviso aparece, mas não é anunciado
  const quiet = typeof document !== "undefined" && document.documentElement.dataset.announce === "off";
  return (
    <div
      className={clsx(s.toast, s[tone], item.leaving && s.leaving)}
      role={quiet ? undefined : urgent ? "alert" : "status"}
      aria-live={quiet ? "off" : urgent ? "assertive" : "polite"}
      onPointerEnter={(e) => e.pointerType === "mouse" && pause()}
      onPointerLeave={(e) => e.pointerType === "mouse" && start()}
      onFocus={pause}
      onBlur={start}
      onPointerDown={(e) => e.pointerType !== "mouse" && pause()}
      onPointerUp={(e) => e.pointerType !== "mouse" && start()}
      onPointerCancel={(e) => e.pointerType !== "mouse" && start()}
    >
      <span className={s.icon} aria-hidden="true">
        {item.loading ? (
          <Loader mono size={20} label={null} />
        ) : (
          <Icon name={ICON[tone]} size={20} />
        )}
      </span>
      <div className={s.text}>
        <div className={s.head}>
          <div className={s.title}>{item.title}</div>
          <span className={s.time}>{since}</span>
        </div>
        {item.message && <div className={s.message}>{item.message}</div>}
        {actions.length > 0 && (
          <div className={s.actions}>
            {actions.map((x, n) => (
              <Button
                key={x.label}
                size="sm"
                variant={n === 0 ? "primary" : "secondary"}
                onClick={() => {
                  x.onClick();
                  onClose();
                }}
              >
                {x.label}
              </Button>
            ))}
          </div>
        )}
      </div>
      <button
        type="button"
        className={s.close}
        onClick={onClose}
        aria-label="Fechar notificação"
        title="Fechar"
      >
        <Icon name="fechar" size={16} />
      </button>
      {life != null && (
        <span
          className={clsx(s.bar, paused && s.barPaused)}
          style={{ "--life": `${life}ms` } as CSSProperties}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

/** "agora", "há 2 min": o aviso crítico pode ficar um bom tempo na tela */
function useSince(at: number) {
  const [now, setNow] = useState(at);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(t);
  }, []);
  const min = Math.floor((now - at) / 60000);
  return min < 1 ? "agora" : min < 60 ? `há ${min} min` : `há ${Math.floor(min / 60)} h`;
}

/** toast.show({ tone, title, message }) em qualquer componente abaixo do ToastProvider. */
export function useToast(): Api {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast precisa do ToastProvider");
  return ctx;
}
