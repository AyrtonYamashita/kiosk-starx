import type { RoutePointTuple } from "@/lib/api";
import { TZ } from "@/lib/format";

/*
  Contas do histórico de rotas, no navegador: trechos (sem dado por mais de 10 min = trecho novo, sem linha reta
  ligando), distância percorrida e paradas (5 min ou mais num raio de 60 m).
*/

export const GAP_MS = 10 * 60_000;
const STOP_MS = 5 * 60_000;
const STOP_RADIUS_M = 60;

export type Stop = { from: number; to: number; lat: number; lon: number };

export function distanceM(a: RoutePointTuple, b: RoutePointTuple): number {
  const r = 6_371_000;
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad;
  const dLon = (b[2] - a[2]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

/** Trechos contínuos (cada um com 1 ponto ou mais). */
export function segments(points: RoutePointTuple[]): RoutePointTuple[][] {
  const out: RoutePointTuple[][] = [];
  for (const p of points) {
    const cur = out[out.length - 1];
    if (cur && p[0] - cur[cur.length - 1][0] <= GAP_MS) cur.push(p);
    else out.push([p]);
  }
  return out;
}

/** Distância percorrida em metros (só dentro dos trechos). */
export function travelled(points: RoutePointTuple[]): number {
  let d = 0;
  for (const seg of segments(points)) for (let i = 1; i < seg.length; i++) d += distanceM(seg[i - 1], seg[i]);
  return d;
}

/** Paradas: o aparelho ficou 5 min ou mais a até 60 m do primeiro ponto do grupo. */
export function stops(points: RoutePointTuple[]): Stop[] {
  const out: Stop[] = [];
  let i = 0;
  while (i < points.length) {
    let j = i;
    while (j + 1 < points.length && distanceM(points[i], points[j + 1]) <= STOP_RADIUS_M && points[j + 1][0] - points[j][0] <= GAP_MS) j++;
    if (points[j][0] - points[i][0] >= STOP_MS) {
      const group = points.slice(i, j + 1);
      out.push({
        from: points[i][0],
        to: points[j][0],
        lat: group.reduce((a, p) => a + p[1], 0) / group.length,
        lon: group.reduce((a, p) => a + p[2], 0) / group.length,
      });
      i = j + 1;
    } else i++;
  }
  return out;
}

/** Minutos desde a meia-noite no fuso da operação. */
export function minuteOf(ms: number): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return Number(p.hour) * 60 + Number(p.minute);
}

export const clock = (ms: number) => new Date(ms).toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
export const hhmm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

export function duration(ms: number): string {
  const min = Math.round(ms / 60_000);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, "0")}` : ""}`;
}

export const km = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`);

const WEEK = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
/** "seg, 22/12" */
export const dayName = (date: string) => `${WEEK[new Date(`${date}T12:00:00Z`).getUTCDay()]}, ${date.slice(8, 10)}/${date.slice(5, 7)}`;

/** "Seg a sáb, das 06:00 às 22:00" */
export function scheduleText(s: { on: boolean; days: number[]; start: number; end: number }): string {
  if (!s.on) return "Desligado";
  const d = [...s.days].sort();
  const run = d.length > 2 && d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  const days = d.length === 7 ? "Todos os dias" : run ? `${WEEK[d[0]]} a ${WEEK[d[d.length - 1]]}` : d.map((x) => WEEK[x]).join(", ");
  return `${days[0].toUpperCase()}${days.slice(1)}, das ${hhmm(s.start)} às ${s.end === 1440 ? "24:00" : hhmm(s.end)}`;
}

/** Hoje (AAAA-MM-DD) no fuso da operação. */
export function todayIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
