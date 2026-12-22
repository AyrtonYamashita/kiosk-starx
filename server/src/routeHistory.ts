import { z } from "zod";
import type { Db } from "./db.js";

/*
  Histórico de rotas dos celulares (migração 027). O app grava a posição só no expediente da empresa e manda os pontos
  no check-in; o servidor confere de novo o expediente (relógio errado no aparelho ou horário mudado no painel) e guarda
  por ROUTE_RETENTION_DAYS (30 dias, retention.ts).
*/

/** Ponto como o app manda: t em ms (época), acc em metros, spd em m/s. */
export const RoutePoint = z.object({
  t: z.number().int().positive(),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  acc: z.number().min(0).max(100_000).nullable().optional(),
  spd: z.number().min(0).max(200).nullable().optional(),
});
export type RoutePoint = z.infer<typeof RoutePoint>;

export interface RouteSchedule {
  /** Desligado = o app não grava (fica só a última posição). */
  on: boolean;
  /** Dias da semana (0 = domingo … 6 = sábado). */
  days: number[];
  /** Minutos desde a meia-noite: início incluído, fim excluído; fim < início = passa da meia-noite. */
  start: number;
  end: number;
  /** Fuso da operação (os horários valem nele, não no do aparelho). */
  tz: string;
}

export const ScheduleBody = z
  .object({
    on: z.boolean(),
    days: z.array(z.number().int().min(0).max(6)).max(7),
    start: z.number().int().min(0).max(1439),
    end: z.number().int().min(0).max(1440),
  })
  .refine((s) => !s.on || (s.days.length > 0 && s.start !== s.end), { message: "escolha ao menos um dia e um horário de início diferente do fim" });

export async function routeSchedule(db: Db, tenantId: string, tz: string): Promise<RouteSchedule> {
  const r = (
    await db.query<{ route_history: boolean; route_days: number[]; route_start: number; route_end: number }>(
      "SELECT route_history, route_days, route_start, route_end FROM ops_settings WHERE tenant_id = $1",
      [tenantId],
    )
  ).rows[0];
  if (!r) return { on: true, days: [1, 2, 3, 4, 5, 6], start: 360, end: 1320, tz };
  return { on: r.route_history, days: [...r.route_days].sort(), start: r.route_start, end: r.route_end, tz };
}

const formatters = new Map<string, Intl.DateTimeFormat>();
const WEEKDAY: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Dia da semana e minuto do dia no fuso. */
export function localParts(ms: number, tz: string): { weekday: number; minute: number } {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    formatters.set(tz, f);
  }
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { weekday: WEEKDAY[p.weekday] ?? 0, minute: Number(p.hour) * 60 + Number(p.minute) };
}

/**
 * O instante cai no expediente? Horário que passa da meia-noite (ex.: 22h às 06h) conta no dia em que começou:
 * sábado 23h e domingo 03h valem se o sábado estiver marcado.
 */
export function inSchedule(ms: number, s: Pick<RouteSchedule, "on" | "days" | "start" | "end" | "tz">): boolean {
  if (!s.on || !s.days.length) return false;
  const { weekday, minute } = localParts(ms, s.tz);
  if (s.start < s.end) return s.days.includes(weekday) && minute >= s.start && minute < s.end;
  if (minute >= s.start) return s.days.includes(weekday);
  return minute < s.end && s.days.includes((weekday + 6) % 7);
}

/**
 * Guarda os pontos (repetidos são ignorados: o app reenvia até receber a confirmação). Pontos fora do expediente,
 * com mais de 31 dias ou no futuro não entram. Devolve o maior `t` recebido: o app apaga da fila tudo até ele.
 */
export async function ingestRoute(db: Db, tenantId: string, deviceId: string, points: RoutePoint[], schedule: RouteSchedule, now = Date.now()): Promise<{ upTo: number | null; stored: number }> {
  if (!points.length) return { upTo: null, stored: 0 };
  const upTo = Math.max(...points.map((p) => p.t));
  const keep = points.filter((p) => p.t > now - 31 * 86_400_000 && p.t < now + 5 * 60_000 && inSchedule(p.t, schedule));
  if (!keep.length) return { upTo, stored: 0 };
  const r = await db.query(
    `INSERT INTO device_route_points (tenant_id, device_id, at, lat, lon, accuracy_m, speed_mps)
     SELECT $1, $2, to_timestamp(t / 1000.0), lat, lon, acc, spd
     FROM unnest($3::bigint[], $4::float8[], $5::float8[], $6::real[], $7::real[]) AS u(t, lat, lon, acc, spd)
     ON CONFLICT DO NOTHING`,
    [tenantId, deviceId, keep.map((p) => p.t), keep.map((p) => p.lat), keep.map((p) => p.lon), keep.map((p) => p.acc ?? null), keep.map((p) => p.spd ?? null)],
  );
  return { upTo, stored: r.rowCount ?? 0 };
}

export interface RouteDay {
  date: string;
  points: number;
}

/** Dias com rota (no fuso da operação), mais recente primeiro. */
export async function routeDays(db: Db, tenantId: string, deviceId: string, tz: string): Promise<RouteDay[]> {
  const r = await db.query<{ day: string; points: number }>(
    `SELECT to_char((at AT TIME ZONE $3)::date, 'YYYY-MM-DD') AS day, count(*)::int AS points
     FROM device_route_points WHERE tenant_id = $1 AND device_id = $2
     GROUP BY 1 ORDER BY 1 DESC LIMIT 40`,
    [tenantId, deviceId, tz],
  );
  return r.rows.map((x) => ({ date: x.day, points: x.points }));
}

/** Pontos de um dia (no fuso da operação), em ordem: [t ms, lat, lon, precisão m | null, velocidade m/s | null]. */
export async function routeOf(db: Db, tenantId: string, deviceId: string, date: string, tz: string) {
  const r = await db.query<{ t: string; lat: number; lon: number; acc: number | null; spd: number | null }>(
    `SELECT (extract(epoch FROM at) * 1000)::bigint AS t, lat, lon, accuracy_m AS acc, speed_mps AS spd
     FROM device_route_points
     WHERE tenant_id = $1 AND device_id = $2
       AND at >= ($3::date)::timestamp AT TIME ZONE $4 AND at < ($3::date + 1)::timestamp AT TIME ZONE $4
     ORDER BY at LIMIT 20000`,
    [tenantId, deviceId, date, tz],
  );
  return r.rows.map((p) => [Number(p.t), p.lat, p.lon, p.acc, p.spd] as const);
}
