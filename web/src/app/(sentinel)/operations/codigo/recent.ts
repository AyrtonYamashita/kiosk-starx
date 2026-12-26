"use client";

import { useSyncExternalStore } from "react";

/**
 * Buscas recentes da Consultar carga: só neste navegador (localStorage), nada vai para o servidor.
 * A chave é a mesma da tela antiga, para quem já tinha buscas não perder a lista.
 */
const KEY = "starx.consulta.recentes";
const MAX = 8;
export type Recent = { code: string; at: number };

function read(): Recent[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.code === "string" && typeof x.at === "number").slice(0, MAX) : [];
  } catch {
    return [];
  }
}
function write(list: Recent[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
  } catch {}
  window.dispatchEvent(new Event(KEY));
}
const subscribe = (cb: () => void) => {
  window.addEventListener(KEY, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(KEY, cb);
    window.removeEventListener("storage", cb);
  };
};
let cacheRaw: string | null = null;
let cached: Recent[] = [];
const snapshot = () => {
  let raw = "";
  try {
    raw = localStorage.getItem(KEY) ?? "";
  } catch {}
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    cached = read();
  }
  return cached;
};
const none: Recent[] = [];

export function useRecent(): Recent[] {
  return useSyncExternalStore(subscribe, snapshot, () => none);
}
export function remember(code: string) {
  write([{ code, at: Date.now() }, ...read().filter((x) => x.code !== code)]);
}
export function clearRecent() {
  write([]);
}
