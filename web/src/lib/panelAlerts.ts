"use client";

import { useSyncExternalStore } from "react";

/*
  Preferências dos avisos que aparecem DENTRO do painel (pilha de avisos), separadas das notificações do celular:
  - "No painel" (liga/desliga tudo neste navegador): guardada no próprio navegador, porque vale só para ele;
  - quais eventos avisar: as mesmas escolhas de "Avisar quando" da Conta (salvas no servidor), espelhadas aqui
    assim que a pessoa muda (evento EVENTS_CHANGED), sem precisar recarregar.
*/

export type AlertEvent = "start" | "done" | "stopped" | "scan_error";

const PANEL_KEY = "starx.avisos.painel";
const EVENTS_KEY = "starx.avisos.eventos";
export const EVENTS_CHANGED = "starx:avisos-eventos";

const read = <T,>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
};
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
  window.dispatchEvent(new Event(EVENTS_CHANGED));
};

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENTS_CHANGED, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENTS_CHANGED, cb);
    window.removeEventListener("storage", cb);
  };
};

/** "No painel" ligado neste navegador (padrão: ligado). */
export function usePanelAlertsOn(): boolean {
  return useSyncExternalStore(subscribe, () => read(PANEL_KEY, true), () => true);
}
export const setPanelAlertsOn = (on: boolean) => write(PANEL_KEY, on);

/** Eventos escolhidos em "Avisar quando" (null enquanto não se sabe: o painel ainda não buscou no servidor). */
let cacheRaw: string | null = null;
let cache: AlertEvent[] | null = null;
const eventsSnapshot = () => {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(EVENTS_KEY);
  } catch {}
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    cache = raw === null ? null : read<AlertEvent[] | null>(EVENTS_KEY, null);
  }
  return cache;
};
export function useAlertEvents(): AlertEvent[] | null {
  return useSyncExternalStore(subscribe, eventsSnapshot, () => null);
}
export const setAlertEvents = (events: AlertEvent[]) => write(EVENTS_KEY, events);
