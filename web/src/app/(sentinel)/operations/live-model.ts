import type { OpsCard } from "@/lib/api";
import { isOffline } from "@/lib/opsFormat";

/**
 * Sem atividade de bipagem há mais de 5 min com a carga aberta: "Parado". Atividade = aumento de lidos ou qualquer
 * código bipado (lastActivityAt); o contador do SSW sozinho atrasa e marcava "Parado" quem estava bipando.
 */
export const IDLE_AFTER_MS = 5 * 60_000;

/** Situação do card: Em operação, Parado, Logado (sem carga), Tela desligada; e livre (ninguém logado). */
export type Cat = "op" | "idle" | "logged" | "off" | "free";

export function catOf(c: OpsCard, now: number): Cat {
  const op = c.operation;
  const screenOff = c.screen === "apagada" || c.screen === "desligado";
  if (screenOff || isOffline(c.lastSeenAt, now)) return c.user || op ? "off" : "free";
  if (op) return now - new Date(op.lastActivityAt ?? op.lastScanAt ?? op.startedAt).getTime() > IDLE_AFTER_MS ? "idle" : "op";
  return c.user ? "logged" : "free";
}

/** filtros da tela (a ordem dos chips) */
export const FILTERS: { key: Exclude<Cat, "free">; label: string }[] = [
  { key: "op", label: "Em operação" },
  { key: "idle", label: "Parado" },
  { key: "logged", label: "Logado" },
  { key: "off", label: "Tela desligada" },
];

/** funções do leitor do SSW (as mesmas do servidor) e "sem função" (logado sem carga) */
export const FUNCTIONS: { value: string; label: string }[] = [
  { value: "manifesto", label: "Descarga de Manifesto" },
  { value: "coleta", label: "Descarga de Coleta" },
  { value: "romaneio", label: "Descarga de Romaneio" },
  { value: "carga_manifesto", label: "Carga de Manifesto" },
  { value: "carga_coleta", label: "Carga de Coleta" },
  { value: "carga_romaneio", label: "Carga de Romaneio" },
  { value: "none", label: "Sem função" },
];

/** filtros do painel (unidade, estados, funções e parte do nome) */
export type LiveFilters = { unit: string; cats: Cat[]; fns: string[]; who: string };
export const NO_FILTERS: LiveFilters = { unit: "", cats: [], fns: [], who: "" };
export const countFilters = (f: LiveFilters) => (f.unit ? 1 : 0) + f.cats.length + f.fns.length + (f.who.trim() ? 1 : 0);
export function matches(c: OpsCard, cat: Cat, f: LiveFilters): boolean {
  if (f.unit && c.branch !== f.unit) return false;
  if (f.cats.length && !f.cats.includes(cat)) return false;
  if (f.fns.length && !f.fns.includes(c.operation ? c.operation.fn : "none")) return false;
  const q = f.who.trim().toLocaleLowerCase("pt-BR");
  if (q && !personName(c).toLocaleLowerCase("pt-BR").includes(q)) return false;
  return true;
}

/** gráfico do card: a última hora em faixas de 5 min */
export const BAND_MS = 5 * 60_000;
export const BANDS = 12;

/**
 * Volumes por faixa de 5 min na última hora, terminando na faixa atual. O servidor manda as faixas da hora em que o
 * card mudou; com o coletor parado o card não muda, então a janela anda com o relógio aqui (faixas novas = zero).
 */
export function lastHour(r: { start: string; counts: number[] } | undefined, now: number): number[] {
  const out = new Array<number>(BANDS).fill(0);
  if (!r) return out;
  const start = Date.parse(r.start);
  const first = Math.floor(now / BAND_MS) * BAND_MS - (BANDS - 1) * BAND_MS;
  for (let i = 0; i < BANDS; i++) {
    const k = Math.round((first + i * BAND_MS - start) / BAND_MS);
    if (k >= 0 && k < r.counts.length) out[i] = r.counts[k];
  }
  return out;
}

/** ritmo em volumes por minuto, a partir do tempo médio por volume */
export function perMinute(avgSecPerVolume: number | null): string | null {
  if (!avgSecPerVolume || avgSecPerVolume <= 0) return null;
  const v = 60 / avgSecPerVolume;
  return v.toLocaleString("pt-BR", { maximumFractionDigits: v < 10 ? 1 : 0 });
}

export const personName = (c: OpsCard) => c.user ?? c.deviceName;
