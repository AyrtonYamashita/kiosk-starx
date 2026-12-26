import type { RoutePointTuple } from "@/lib/api";
import { TZ } from "@/lib/format";

/*
  Contas do histórico de trajetos, no navegador. Trecho: sem dado por mais de 10 min começa um trecho novo (sem linha
  reta ligando). Parada: 5 min ou mais num raio de 60 m. Trajeto: o movimento entre duas paradas (ou entre o começo e
  o fim de um trecho), com pelo menos 200 m percorridos.
*/

export const GAP_MS = 10 * 60_000;
const STOP_MS = 5 * 60_000;
const STOP_RADIUS_M = 60;
const TRIP_MIN_M = 200;

export type Stop = { from: number; to: number };
export type Trip = {
  from: number;
  to: number;
  distanceM: number;
  points: RoutePointTuple[];
};

export function distanceM(a: RoutePointTuple, b: RoutePointTuple): number {
  const r = 6_371_000;
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad;
  const dLon = (b[2] - a[2]) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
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
  for (const seg of segments(points))
    for (let i = 1; i < seg.length; i++) d += distanceM(seg[i - 1], seg[i]);
  return d;
}

/** Paradas de um trecho: o aparelho ficou 5 min ou mais a até 60 m do primeiro ponto do grupo. */
function stops(points: RoutePointTuple[]): Stop[] {
  const out: Stop[] = [];
  let i = 0;
  while (i < points.length) {
    let j = i;
    while (
      j + 1 < points.length &&
      distanceM(points[i], points[j + 1]) <= STOP_RADIUS_M
    )
      j++;
    if (points[j][0] - points[i][0] >= STOP_MS) {
      out.push({ from: points[i][0], to: points[j][0] });
      i = j + 1;
    } else i++;
  }
  return out;
}

/** Trajetos do dia, do mais recente para o mais antigo. */
export function trips(points: RoutePointTuple[]): Trip[] {
  const out: Trip[] = [];
  for (const seg of segments(points)) {
    if (seg.length < 2) continue;
    const st = stops(seg);
    // o movimento fica entre o fim de uma parada e o começo da próxima
    const cuts: [number, number][] = [];
    let start = seg[0][0];
    for (const s of st) {
      cuts.push([start, s.from]);
      start = s.to;
    }
    cuts.push([start, seg[seg.length - 1][0]]);
    for (const [a, b] of cuts) {
      if (b <= a) continue;
      const pts = seg.filter((p) => p[0] >= a && p[0] <= b);
      if (pts.length < 2) continue;
      const d = travelled(pts);
      if (d >= TRIP_MIN_M)
        out.push({
          from: pts[0][0],
          to: pts[pts.length - 1][0],
          distanceM: d,
          points: pts,
        });
    }
  }
  return out.reverse();
}

export const clock = (ms: number) =>
  new Date(ms).toLocaleTimeString("pt-BR", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
  });
export const hhmm = (min: number) =>
  `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** "45 min", "1 h 33" */
export function duration(ms: number): string {
  const min = Math.round(ms / 60_000);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, "0")}` : ""}`;
}

export const km = (m: number) =>
  m < 1000
    ? `${Math.round(m)} m`
    : `${(m / 1000).toFixed(1).replace(".", ",")} km`;

const WEEK = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** Hoje (AAAA-MM-DD) no fuso da operação. */
export function todayIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** "Hoje", "Ontem" ou "20/12". */
export function dayLabel(date: string): string {
  const today = todayIso();
  if (date === today) return "Hoje";
  const y = new Date(`${today}T12:00:00Z`);
  y.setUTCDate(y.getUTCDate() - 1);
  if (date === y.toISOString().slice(0, 10)) return "Ontem";
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

/** "Hoje", "Ontem" ou "seg, 20/12" (escolha do dia). */
export function dayOption(date: string): string {
  const l = dayLabel(date);
  return l.includes("/")
    ? `${WEEK[new Date(`${date}T12:00:00Z`).getUTCDay()]}, ${l}`
    : l;
}

/** "Seg a sáb, das 06:00 às 22:00" */
export function scheduleText(s: {
  on: boolean;
  days: number[];
  start: number;
  end: number;
}): string {
  if (!s.on) return "Desligada";
  const d = [...s.days].sort();
  const run = d.length > 2 && d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  const days =
    d.length === 7
      ? "Todos os dias"
      : run
        ? `${WEEK[d[0]]} a ${WEEK[d[d.length - 1]]}`
        : d.map((x) => WEEK[x]).join(", ");
  return `${days[0].toUpperCase()}${days.slice(1)}, das ${hhmm(s.start)} às ${s.end === 1440 ? "24:00" : hhmm(s.end)}`;
}
