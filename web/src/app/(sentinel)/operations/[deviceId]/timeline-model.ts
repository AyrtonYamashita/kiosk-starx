import type { OpsDetail } from "@/lib/api";
import { fmtTime } from "@/lib/opsFormat";

/**
 * Pausa = intervalo sem bipar (nem correta nem erro) a partir deste tamanho: 3 min, confirmado em 28/12/2026. A regra
 * é só do painel (a API não calcula pausas e não encerra a carga por inatividade). Mude só aqui.
 */
export const PAUSE_MS = 3 * 60_000;

const MIN = 60_000;

export type Tick = { at: number; qty: number };
export type ErrorMark = { at: number; message: string | null };
export type Pause = { from: number; to: number; ongoing: boolean };

export type Timeline = {
  /** início e fim do eixo (arredondados a 10 min, como no design) */
  d0: number;
  d1: number;
  start: number;
  /** fim da carga, ou agora se aberta */
  end: number;
  open: boolean;
  correct: Tick[];
  errors: ErrorMark[];
  pauses: Pause[];
  pausedMs: number;
  activeMs: number;
  /** trecho com mais erros (arredondado a 1 ou 5 min) */
  worst: { from: number; to: number; count: number } | null;
  okCount: number;
  errCount: number;
};

/** "3 min 45 s", "56 min 45 s", "1 h 05", "12 s" */
export function fmtSpan(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h) return `${h} h ${String(m).padStart(2, "0")}`;
  if (m) return r ? `${m} min ${r} s` : `${m} min`;
  return `${r} s`;
}

const WORDS = ["Nenhuma", "Uma", "Duas", "Três", "Quatro", "Cinco", "Seis", "Sete", "Oito", "Nove", "Dez"];
const pausesWord = (n: number) => `${WORDS[n] ?? n} ${n === 1 ? "pausa" : "pausas"}`;
const errorsWord = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "erro" : "erros"}`;

/**
 * Linha do tempo da carga a partir das mesmas bipagens do histórico: corretas (cada aumento de "lidos"), erros
 * (código recusado pelo SSW, com a mensagem) e pausas (PAUSE_MS ou mais sem bipar; numa carga aberta, a pausa em
 * curso vai até agora).
 */
export function buildTimeline(d: OpsDetail, now: number): Timeline | null {
  const op = d.operation;
  if (!op) return null;
  const start = new Date(op.startedAt).getTime();
  const open = !op.endedAt;
  const end = Math.max(start + MIN, open ? now : new Date(op.endedAt!).getTime());
  const correct: Tick[] = d.scans.map((x) => ({ at: new Date(x.at).getTime(), qty: Math.max(1, x.delta) })).sort((a, b) => a.at - b.at);
  const errors: ErrorMark[] = (d.codes ?? [])
    .filter((c) => c.kind === "erro")
    .map((c) => ({ at: new Date(c.at).getTime(), message: c.error ?? null }))
    .sort((a, b) => a.at - b.at);

  const times = [...correct.map((x) => x.at), ...errors.map((x) => x.at)].sort((a, b) => a - b);
  const pauses: Pause[] = [];
  for (let i = 1; i < times.length; i++) if (times[i] - times[i - 1] >= PAUSE_MS) pauses.push({ from: times[i - 1], to: times[i], ongoing: false });
  if (open && times.length && end - times[times.length - 1] >= PAUSE_MS) pauses.push({ from: times[times.length - 1], to: end, ongoing: true });
  const pausedMs = pauses.reduce((a, p) => a + (p.to - p.from), 0);

  // trecho com mais erros: janela de ~1/5 da carga (5 a 30 min), apertada nos erros e arredondada
  let worst: Timeline["worst"] = null;
  if (errors.length >= 2) {
    const span = end - start;
    const w = Math.min(30 * MIN, Math.max(5 * MIN, span / 5));
    let best = { i: 0, j: 0, n: 0 };
    for (let i = 0, j = 0; i < errors.length; i++) {
      while (j < errors.length && errors[j].at - errors[i].at <= w) j++;
      if (j - i > best.n) best = { i, j, n: j - i };
    }
    if (best.n >= 2) {
      const step = span <= 30 * MIN ? MIN : 5 * MIN;
      const from = Math.floor(errors[best.i].at / step) * step;
      const to = Math.max(from + step, Math.ceil((errors[best.j - 1].at + 1) / step) * step);
      worst = { from, to, count: best.n };
    }
  }

  const ten = 10 * MIN;
  const d0 = Math.floor(start / ten) * ten;
  const d1 = Math.max(d0 + ten, Math.ceil(end / ten) * ten);
  const okCount = correct.reduce((a, x) => a + x.qty, 0);
  return { d0, d1, start, end, open, correct, errors, pauses, pausedMs, activeMs: Math.max(0, end - start - pausedMs), worst, okCount, errCount: errors.length };
}

/** Título-resumo do card (o que aconteceu na carga). */
export function timelineTitle(t: Timeline): string {
  const p = t.pauses.length;
  const e = t.errCount;
  const where = t.worst ? `, com os erros concentrados entre ${fmtTime(new Date(t.worst.from).toISOString())} e ${fmtTime(new Date(t.worst.to).toISOString())}` : "";
  const all = `todas as ${t.okCount.toLocaleString("pt-BR")} ${t.okCount === 1 ? "leitura correta" : "leituras corretas"}`;
  if (t.okCount + e === 0) return "Ainda sem bipagens nesta carga";
  if (!p && !e) return `Sem pausas e sem erros: operação contínua, ${all}`;
  if (!e) return `${pausesWord(p)} e nenhum erro: ${all}`;
  if (!p) return `Sem pausas e ${errorsWord(e)}${where}`;
  return `${pausesWord(p)} e ${errorsWord(e)}${where}`;
}

/** "2 pausas, 8 min 15 s" ou "sem pausas" (cartão Tempo de operação). */
export function pausesNote(t: Timeline): string {
  return t.pauses.length ? `${t.pauses.length} ${t.pauses.length === 1 ? "pausa" : "pausas"}, ${fmtSpan(t.pausedMs)}` : "sem pausas";
}
