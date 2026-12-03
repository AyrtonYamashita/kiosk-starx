"use client";

import Link from "@/components/Link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ChevronRight, Clock } from "lucide-react";

const KEY = "starx.consulta.recentes";
const MAX = 6;
type Item = { code: string; at: number };

function read(): Item[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.code === "string" && typeof x.at === "number").slice(0, MAX) : [];
  } catch {
    return [];
  }
}
function write(list: Item[]) {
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
let cache = "";
let cached: Item[] = [];
const snapshot = () => {
  let raw = "";
  try {
    raw = localStorage.getItem(KEY) ?? "";
  } catch {}
  if (raw !== cache) {
    cache = raw;
    cached = read();
  }
  return cached;
};
const empty: Item[] = [];

const when = (t: number) => {
  const d = new Date(t);
  const today = new Date();
  const hm = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === today.toDateString()) return `hoje ${hm}`;
  const y = new Date(today);
  y.setDate(y.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return `ontem ${hm}`;
  return `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} ${hm}`;
};

/** Guarda o código consultado (só neste navegador) para a lista "Buscas recentes". */
export function RememberSearch({ code }: { code: string }) {
  useEffect(() => {
    if (!code) return;
    write([{ code, at: Date.now() }, ...read().filter((x) => x.code !== code)]);
  }, [code]);
  return null;
}

/**
 * Buscas recentes (canvas "Mobile-consulta-vazio"): os últimos códigos consultados neste navegador, com "Limpar".
 * Nada vai para o servidor; sem histórico, o card não aparece.
 */
export function RecentSearches() {
  const list = useSyncExternalStore(subscribe, snapshot, () => empty);
  const [, force] = useState(0);
  if (list.length === 0) return null;
  return (
    <section className="card consulta-card consulta-recent" aria-label="Buscas recentes">
      <div className="consulta-reads-head">
        <h2>Buscas recentes</h2>
        <button
          type="button"
          className="link-button strong"
          onClick={() => {
            write([]);
            force((n) => n + 1);
          }}
        >
          Limpar
        </button>
      </div>
      <ul>
        {list.map((x) => (
          <li key={x.code}>
            <Link href={`/operations/codigo?code=${encodeURIComponent(x.code)}`}>
              <Clock size={20} strokeWidth={1.75} aria-hidden />
              <span className="consulta-recent-main">
                <span className="code">{x.code}</span>
                <span className="sub">Volume · {when(x.at)}</span>
              </span>
              <ChevronRight size={18} strokeWidth={1.75} aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
