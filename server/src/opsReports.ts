import { asSystem, type Db } from "./db.js";

/*
  Relatórios da operação (tela /reports do painel): tudo calculado das cargas (ops_operations), dos códigos bipados
  (ops_scans) e dos coletores, no fuso da operação. Definições (RELATORIOS.md, confirmadas com o dono do sistema):

  - Período: os últimos N dias inteiros no fuso da operação (hoje conta), comparados aos N dias anteriores.
  - Cargas concluídas: iniciadas no período e encerradas como "concluded".
  - Volumes bipados: volumes lidos com sucesso nas sessões (ops_operations.scans).
  - Tempo médio por carga: do início ao fim, só das concluídas.
  - Cargas com erro: iniciadas com ao menos um erro de bipagem ÷ iniciadas.
  - Bipagens sem erro: lidas ÷ (lidas + recusadas pelo SSW).
  - Volumes por hora do colaborador: volumes ÷ horas das cargas dele em que bipou algo.
  - Entre bipagens: intervalo médio entre bipagens que aumentaram "lidos".
  - Doca não existe na origem: o agrupamento "onde mais se erra" é por unidade (filial do SSW da carga).
  - Motivos de parada: só os que o sistema registra (sem "bateria acabou": a bateria não fica guardada por carga).
  - Colaborador anonimizado (LGPD) não tem usuário: entra nos totais e médias, mas não aparece por nome.
*/

export const REPORT_DAYS = [7, 30, 90] as const;
export type ReportDays = (typeof REPORT_DAYS)[number];

export interface Shift {
  name: string;
  /** minutos desde a meia-noite (fuso da operação) */
  start: number;
}
export const DEFAULT_SHIFTS: Shift[] = [
  { name: "Manhã", start: 360 },
  { name: "Tarde", start: 840 },
  { name: "Noite", start: 1320 },
];

/** Mínimo de cargas para concorrer a "Menos erros" (cai para 10 quando ninguém chega a 50 no período). */
const FEWEST_ERRORS_MIN = [50, 10];
/** Mínimo para "Mais eficiente" e "Mais rápido": poucas cargas ou bipagens distorcem a média. */
const MIN_LOADS_EFFICIENT = 5;
const MIN_SCANS_FAST = 50;

const STOP_LABEL: Record<string, string> = {
  signal_lost: "Sem sinal",
  tela_apagada: "Tela apagada",
  desligado: "Coletor desligado",
  interrupted: "Interrompida no coletor",
  left: "Saiu sem concluir",
  replaced: "Trocou de placa",
};

const n = (v: unknown) => (v == null ? 0 : Number(v));
const nn = (v: unknown) => (v == null ? null : Number(v));
const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : null);

export interface ReportOptions {
  days: ReportDays;
  branch: string | null;
}

/** Ordena e completa o fim de cada turno (até o começo do próximo, dando a volta na meia-noite). */
export function shiftRanges(shifts: Shift[]) {
  const s = [...shifts].sort((a, b) => a.start - b.start);
  return s.map((x, i) => ({ name: x.name, start: x.start, end: s[(i + 1) % s.length].start }));
}

/** Turno de um minuto do dia: o último que começou até ele (antes do primeiro = o último, que vem da véspera). */
export function shiftOf(minute: number, shifts: Shift[]) {
  const s = [...shifts].sort((a, b) => a.start - b.start);
  let idx = s.length - 1;
  for (let i = 0; i < s.length; i++) if (s[i].start <= minute) idx = i;
  return idx;
}

export async function buildReport(db: Db, tz: string, tenant: string, opts: ReportOptions) {
  const { days, branch } = opts;
  // limites do período no fuso da operação: [início, agora) e [início - N dias, início)
  const bounds = (
    await db.query<{ from: Date; prev_from: Date; now: Date }>(
      `SELECT ((date_trunc('day', now() AT TIME ZONE '${tz}') - make_interval(days => $1 - 1)) AT TIME ZONE '${tz}') AS "from",
              ((date_trunc('day', now() AT TIME ZONE '${tz}') - make_interval(days => 2 * $1 - 1)) AT TIME ZONE '${tz}') AS prev_from,
              now() AS now`,
      [days],
    )
  ).rows[0];
  const from = bounds.from;
  const prevFrom = bounds.prev_from;
  const to = bounds.now;
  // filtro comum das cargas: empresa, unidade e janela [a, b)
  const OPS = `o.tenant_id = $1 AND ($2::text IS NULL OR o.branch = $2) AND o.started_at >= $3 AND o.started_at < $4`;
  const cur = [tenant, branch, from, to];

  const totals = async (a: Date, b: Date) =>
    (
      await db.query(
        `SELECT count(*)::int AS started,
                (count(*) FILTER (WHERE o.end_reason = 'concluded'))::int AS concluded,
                (count(*) FILTER (WHERE o.ended_at IS NOT NULL AND o.end_reason <> 'concluded'))::int AS stopped,
                (count(*) FILTER (WHERE o.scan_errors > 0))::int AS with_errors,
                COALESCE(sum(o.scans), 0)::bigint AS scans,
                COALESCE(sum(o.scan_errors), 0)::bigint AS errors,
                avg(extract(epoch FROM o.ended_at - o.started_at)) FILTER (WHERE o.end_reason = 'concluded') AS avg_load_sec
         FROM ops_operations o WHERE ${OPS}`,
        [tenant, branch, a, b],
      )
    ).rows[0];

  const [now, before] = await Promise.all([totals(from, to), totals(prevFrom, from)]);
  const summaryOf = (t: Record<string, unknown>) => ({
    started: n(t.started),
    concluded: n(t.concluded),
    stopped: n(t.stopped),
    withErrors: n(t.with_errors),
    volumes: n(t.scans),
    scanErrors: n(t.errors),
    avgLoadSec: nn(t.avg_load_sec),
    errorLoadsPct: pct(n(t.with_errors), n(t.started)),
    okScansPct: pct(n(t.scans), n(t.scans) + n(t.errors)),
  });

  const [collabRows, errorRows, errorTotal, weekRows, unitRows, shiftRows, heatRows, stopRows, deviceRows, branchRows, shiftCfg] = await Promise.all([
    // por colaborador (anonimizados ficam de fora da lista, mas entram nas médias da equipe abaixo)
    db.query(
      `SELECT o.ssw_user, count(*)::int AS operations,
              (count(*) FILTER (WHERE o.end_reason = 'concluded'))::int AS concluded,
              avg(extract(epoch FROM o.ended_at - o.started_at)) FILTER (WHERE o.end_reason = 'concluded') AS avg_load_sec,
              COALESCE(sum(o.scans), 0)::bigint AS scans, COALESCE(sum(o.scan_errors), 0)::bigint AS errors,
              COALESCE(sum(o.scan_interval_sum_ms), 0)::bigint AS interval_ms, COALESCE(sum(o.scan_interval_count), 0)::bigint AS interval_n,
              COALESCE(sum(extract(epoch FROM COALESCE(o.ended_at, o.last_scan_at, o.started_at) - o.started_at)) FILTER (WHERE o.scans > 0), 0) AS work_sec
       FROM ops_operations o WHERE ${OPS} AND o.ssw_user IS NOT NULL
       GROUP BY o.ssw_user`,
      cur,
    ),
    // erros mais comuns: agrupados pela mensagem normalizada, com o texto mais recente como apareceu no coletor
    db.query(
      `SELECT s.error_key, (array_agg(s.error ORDER BY s.at DESC))[1] AS message, count(*)::int AS count
       FROM ops_scans s JOIN ops_operations o ON o.id = s.operation_id
       WHERE s.kind = 'erro' AND s.at >= $3 AND s.at < $4 AND ${OPS.replace("o.started_at >= $3 AND o.started_at < $4", "true")}
       GROUP BY s.error_key ORDER BY count DESC LIMIT 6`,
      cur,
    ),
    db.query(
      `SELECT count(*)::int AS n FROM ops_scans s JOIN ops_operations o ON o.id = s.operation_id
       WHERE s.kind = 'erro' AND s.at >= $3 AND s.at < $4 AND ${OPS.replace("o.started_at >= $3 AND o.started_at < $4", "true")}`,
      cur,
    ),
    // cargas com erro por semana (segunda a domingo, no fuso da operação)
    db.query(
      `SELECT (date_trunc('week', o.started_at AT TIME ZONE '${tz}'))::date AS week, count(*)::int AS started,
              (count(*) FILTER (WHERE o.scan_errors > 0))::int AS with_errors
       FROM ops_operations o WHERE ${OPS} GROUP BY 1 ORDER BY 1`,
      cur,
    ),
    // onde mais se erra: por unidade (a doca não existe na origem)
    db.query(
      `SELECT COALESCE(o.branch, '') AS branch, COALESCE(sum(o.scan_errors), 0)::bigint AS errors, COALESCE(sum(o.scans), 0)::bigint AS scans
       FROM ops_operations o WHERE ${OPS} GROUP BY 1 HAVING sum(o.scan_errors) > 0 ORDER BY errors DESC LIMIT 6`,
      cur,
    ),
    // tempo das concluídas pelo minuto do dia em que começaram (o turno é decidido abaixo, com a configuração)
    db.query(
      `SELECT (extract(hour FROM o.started_at AT TIME ZONE '${tz}') * 60 + extract(minute FROM o.started_at AT TIME ZONE '${tz}'))::int AS minute,
              count(*)::int AS loads, sum(extract(epoch FROM o.ended_at - o.started_at)) AS sec
       FROM ops_operations o WHERE ${OPS} AND o.end_reason = 'concluded' GROUP BY 1`,
      cur,
    ),
    // movimento: volumes lidos por dia da semana (1 = segunda) e hora
    db.query(
      `SELECT extract(isodow FROM s.at AT TIME ZONE '${tz}')::int AS dow, extract(hour FROM s.at AT TIME ZONE '${tz}')::int AS hour, count(*)::int AS volumes
       FROM ops_scans s JOIN ops_operations o ON o.id = s.operation_id
       WHERE s.kind = 'lido' AND s.at >= $3 AND s.at < $4 AND ${OPS.replace("o.started_at >= $3 AND o.started_at < $4", "true")}
       GROUP BY 1, 2`,
      cur,
    ),
    // por que as cargas pararam (sem sinal se divide pelo aviso que o coletor deu antes de calar)
    db.query(
      `SELECT CASE WHEN o.end_reason = 'signal_lost' THEN COALESCE(o.end_detail, 'signal_lost') ELSE o.end_reason END AS reason, count(*)::int AS count
       FROM ops_operations o WHERE ${OPS} AND o.ended_at IS NOT NULL AND o.end_reason <> 'concluded'
       GROUP BY 1 ORDER BY count DESC`,
      cur,
    ),
    // coletores com mais erros, com a versão do app
    db.query(
      `SELECT d.id, d.name, d.app_version, d.app_version_code, COALESCE(sum(o.scan_errors), 0)::bigint AS errors, COALESCE(sum(o.scans), 0)::bigint AS scans
       FROM ops_operations o JOIN devices d ON d.id = o.device_id
       WHERE ${OPS} GROUP BY d.id HAVING sum(o.scan_errors) > 0 ORDER BY errors DESC LIMIT 5`,
      cur,
    ),
    // unidades para o filtro (as que operaram no último ano)
    db.query(
      `SELECT DISTINCT branch FROM ops_operations WHERE tenant_id = $1 AND branch IS NOT NULL AND started_at >= now() - interval '365 days' ORDER BY 1`,
      [tenant],
    ),
    db.query<{ shifts: Shift[] | null }>("SELECT shifts FROM ops_settings WHERE tenant_id = $1", [tenant]),
  ]);

  // versão publicada do app do kiosk (tabela da plataforma): abaixo dela, a versão do coletor é antiga
  const published = await asSystem(() => db.query<{ ref: string }>("SELECT ref FROM release_channels WHERE kind = 'kiosk' AND channel = 'all'"));
  const latestCode = Number(published.rows[0]?.ref) || null;

  // ---------------------------------------------------------------- colaboradores
  const collaborators = collabRows.rows.map((r) => {
    const scans = n(r.scans);
    const errors = n(r.errors);
    const workSec = n(r.work_sec);
    return {
      user: r.ssw_user as string,
      operations: n(r.operations),
      concluded: n(r.concluded),
      avgLoadSec: nn(r.avg_load_sec),
      volumes: scans,
      scanErrors: errors,
      volumesPerHour: workSec > 0 ? (scans / workSec) * 3600 : null,
      avgIntervalSec: n(r.interval_n) > 0 ? n(r.interval_ms) / n(r.interval_n) / 1000 : null,
      errorPct: pct(errors, scans + errors),
    };
  });

  // médias da equipe: todas as cargas do período (inclusive de anonimizados)
  const team = (
    await db.query(
      `SELECT COALESCE(sum(o.scans), 0)::bigint AS scans, COALESCE(sum(o.scan_errors), 0)::bigint AS errors,
              COALESCE(sum(o.scan_interval_sum_ms), 0)::bigint AS interval_ms, COALESCE(sum(o.scan_interval_count), 0)::bigint AS interval_n,
              COALESCE(sum(extract(epoch FROM COALESCE(o.ended_at, o.last_scan_at, o.started_at) - o.started_at)) FILTER (WHERE o.scans > 0), 0) AS work_sec
       FROM ops_operations o WHERE ${OPS}`,
      cur,
    )
  ).rows[0];
  const teamAvg = {
    avgLoadSec: nn(now.avg_load_sec),
    operationsPerCollaborator: collaborators.length ? collaborators.reduce((a, c) => a + c.operations, 0) / collaborators.length : null,
    volumesPerHour: n(team.work_sec) > 0 ? (n(team.scans) / n(team.work_sec)) * 3600 : null,
    avgIntervalSec: n(team.interval_n) > 0 ? n(team.interval_ms) / n(team.interval_n) / 1000 : null,
    errorPct: pct(n(team.errors), n(team.scans) + n(team.errors)),
  };

  const best = <T>(list: T[], better: (a: T, b: T) => boolean) => list.reduce<T | null>((m, x) => (m === null || better(x, m) ? x : m), null);
  const mostActive = best(collaborators, (a, b) => a.operations > b.operations || (a.operations === b.operations && a.volumes > b.volumes));
  const mostEfficient = best(
    collaborators.filter((c) => c.operations >= MIN_LOADS_EFFICIENT && c.volumesPerHour !== null),
    (a, b) => a.volumesPerHour! > b.volumesPerHour! || (a.volumesPerHour === b.volumesPerHour && (a.errorPct ?? 100) < (b.errorPct ?? 100)),
  );
  const fastest = best(
    collaborators.filter((c) => c.volumes >= MIN_SCANS_FAST && c.avgIntervalSec !== null),
    (a, b) => a.avgIntervalSec! < b.avgIntervalSec!,
  );
  const fewestMin = FEWEST_ERRORS_MIN.find((m) => collaborators.some((c) => c.operations >= m && c.errorPct !== null)) ?? null;
  const fewestErrors =
    fewestMin === null
      ? null
      : best(
          collaborators.filter((c) => c.operations >= fewestMin && c.errorPct !== null),
          (a, b) => a.errorPct! < b.errorPct! || (a.errorPct === b.errorPct && a.operations > b.operations),
        );

  // ---------------------------------------------------------------- turnos
  const shifts = Array.isArray(shiftCfg.rows[0]?.shifts) && shiftCfg.rows[0].shifts.length ? shiftCfg.rows[0].shifts : DEFAULT_SHIFTS;
  const ranges = shiftRanges(shifts);
  const acc = ranges.map(() => ({ loads: 0, sec: 0 }));
  for (const r of shiftRows.rows) {
    const i = shiftOf(n(r.minute), ranges);
    acc[i].loads += n(r.loads);
    acc[i].sec += n(r.sec);
  }

  // ---------------------------------------------------------------- mapa de calor (7 × 24, segunda primeiro)
  const heat = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const r of heatRows.rows) heat[n(r.dow) - 1][n(r.hour)] = n(r.volumes);

  const errorsTotal = n(errorTotal.rows[0]?.n);
  return {
    period: { days, from, to, previousFrom: prevFrom, timeZone: tz },
    branch,
    branches: branchRows.rows.map((r) => r.branch as string),
    summary: { current: summaryOf(now), previous: summaryOf(before) },
    team: teamAvg,
    highlights: {
      mostActive,
      mostEfficient,
      fastest,
      fewestErrors,
      rules: { efficientMinLoads: MIN_LOADS_EFFICIENT, fastestMinVolumes: MIN_SCANS_FAST, fewestErrorsMinLoads: fewestMin },
    },
    collaborators: collaborators.sort((a, b) => (a.avgLoadSec ?? Infinity) - (b.avgLoadSec ?? Infinity) || b.operations - a.operations),
    errors: {
      total: errorsTotal,
      top: errorRows.rows.map((r) => ({ key: r.error_key as string | null, message: (r.message as string | null) ?? "Código recusado", count: n(r.count) })),
      weekly: weekRows.rows.map((r) => ({ week: r.week as string, started: n(r.started), withErrors: n(r.with_errors) })),
    },
    units: unitRows.rows.map((r) => ({ branch: (r.branch as string) || null, errors: n(r.errors), scans: n(r.scans), errorPct: pct(n(r.errors), n(r.scans) + n(r.errors)) })),
    shifts: ranges.map((s, i) => ({ ...s, loads: acc[i].loads, avgLoadSec: acc[i].loads ? acc[i].sec / acc[i].loads : null })),
    heatmap: heat,
    stops: {
      started: n(now.started),
      stopped: n(now.stopped),
      reasons: stopRows.rows.map((r) => ({ reason: r.reason as string, label: STOP_LABEL[r.reason as string] ?? "Outros", count: n(r.count) })),
    },
    devices: deviceRows.rows.map((r) => ({
      id: r.id as string,
      name: r.name as string,
      appVersion: (r.app_version as string | null) ?? null,
      outdated: latestCode !== null && r.app_version_code != null ? Number(r.app_version_code) < latestCode : null,
      errors: n(r.errors),
      scans: n(r.scans),
      errorPct: pct(n(r.errors), n(r.scans) + n(r.errors)),
    })),
  };
}

export type Report = Awaited<ReturnType<typeof buildReport>>;
