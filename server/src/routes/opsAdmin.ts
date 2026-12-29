import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Config } from "../config.js";
import { setTenant, type Db } from "../db.js";
import { allCards, deviceCard, FN_LABEL, opMetrics, type OpsLive } from "../opsLive.js";
import { loadCurve, scansFromCurve } from "../opsRetention.js";
import { OPS_READER_ON_SQL } from "../ops.js";
import { audit } from "../auth.js";
import type { Waker } from "../wake.js";
import { requireModule, tenantOf } from "../tenant.js";
import { readAgainSql, severityOf, severitySql } from "../scanSeverity.js";
import { buildReport, DEFAULT_SHIFTS, REPORT_DAYS, type Shift } from "../opsReports.js";

const ReportQuery = z.object({
  days: z.coerce
    .number()
    .refine((d) => (REPORT_DAYS as readonly number[]).includes(d))
    .default(30),
  branch: z.string().trim().min(1).max(80).optional(),
});

/** Turnos: 1 a 4, nomes curtos, começos diferentes (minutos desde a meia-noite). */
const Shifts = z
  .array(z.object({ name: z.string().trim().min(1).max(20), start: z.number().int().min(0).max(1439) }))
  .min(1)
  .max(4)
  .refine((l) => new Set(l.map((x) => x.start)).size === l.length, "dois turnos começando na mesma hora");

/** Painel (sessão normal, escopo de empresa): cards, detalhe de um coletor e ingresso para a conexão ao vivo. */
export async function opsAdminRoutes(app: FastifyInstance, opts: { db: Db; config: Config; live: OpsLive; waker: Waker }) {
  const { db, config, live, waker } = opts;
  // fuso da operação (validado no config): o dia começa à meia-noite local, não de Brasília nem UTC
  const TZ = config.timeZone;
  // Acompanhamento, Cargas e erros de bipagem: só com a leitura do SSW no plano da empresa
  app.addHook("preHandler", requireModule(db, "ssw_reader"));

  /**
   * Consulta por código de barras (inteiro ou começo): em que carga, coletor, colaborador e hora foi bipado.
   * Com letras e números (ex.: CGB389898-9), procura também o CTRC nas mensagens de erro do SSW: o painel só conhece o
   * CTRC por elas ("Este volume é do CTRC …"), com ou sem o traço do dígito.
   */
  app.get("/v1/admin/ops/scans", async (req, reply) => {
    const code = String((req.query as { code?: string }).code ?? "").trim();
    if (code.length < 3 || code.length > 80) return reply.code(400).send({ error: "invalid_code", message: "Digite pelo menos 3 caracteres do código." });
    const esc = (v: string) => v.replace(/[\\%_]/g, (c) => "\\" + c);
    const prefix = esc(code) + "%";
    // CTRC: o painel só o conhece pelas mensagens de erro do SSW ("Este volume é do CTRC CGB379400-3…", "CTRC 4821937 não
    // pertence…"). Compara só letras e números: aceita "CGB379400-3", "cgb3794003", o número sozinho ("379400", também
    // o começo dele) e "CTRC 4821937". O padrão só tem letras e dígitos (vem do código já limpo), seguro na expressão.
    const n = code.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^CTRC/, "");
    const ctrc = /^[A-Z]{0,4}\d{4,}$/.test(n) ? (/^\d/.test(n) ? `CTRC[A-Z]{0,4}${n}` : `CTRC${n}`) : null;
    const r = await db.query(
      `SELECT s.at, s.code, s.kind, s.read_qty, s.error, sh.id AS shot_id, d.id AS device_id, d.name AS device_name,
              o.id AS op_id, o.fn, o.plate, o.ssw_user, o.branch, o.started_at, o.ended_at, o.end_reason
       FROM ops_scans s JOIN devices d ON d.id = s.device_id LEFT JOIN ops_operations o ON o.id = s.operation_id
       LEFT JOIN ops_scan_shots sh ON sh.device_id = s.device_id AND sh.scan_id = s.scan_id
       WHERE s.tenant_id = $3 AND (s.code = $1 OR s.code LIKE $2
         OR ($4::text IS NOT NULL AND s.kind = 'erro' AND regexp_replace(upper(s.error), '[^A-Z0-9]', '', 'g') ~ $4))
       ORDER BY (s.code = $1) DESC, s.at DESC LIMIT 100`,
      [code, prefix, tenantOf(req), ctrc],
    );
    return {
      results: r.rows.map((x) => ({
        at: x.at,
        code: x.code,
        kind: x.kind,
        error: x.error,
        shotId: x.shot_id ?? null,
        readQty: x.read_qty === null ? null : Number(x.read_qty),
        device: { id: x.device_id, name: x.device_name },
        operation: x.op_id
          ? {
              id: x.op_id,
              fn: x.fn,
              fnLabel: FN_LABEL[x.fn] ?? x.fn,
              plate: x.plate,
              user: x.ssw_user,
              branch: x.branch,
              startedAt: x.started_at,
              endedAt: x.ended_at,
              endReason: x.end_reason,
            }
          : null,
      })),
    };
  });

  /**
   * Erros de bipagem (código recusado pelo SSW, com a mensagem como apareceu na tela): do mais novo para o mais antigo,
   * 100 por página (`before` continua). Filtros: tipo de erro (`type` = mensagem normalizada), colaborador, coletor,
   * placa e período (dias no fuso da operação; sem período, os últimos 7 dias). O resumo conta os tipos com os mesmos
   * filtros, menos o próprio tipo (para a lista de escolha mostrar quantos há de cada).
   */
  const ErrorsQuery = z.object({
    type: z.string().trim().min(1).max(160).optional(),
    user: z.string().trim().max(80).optional(),
    device: z.uuid().optional(),
    // busca por parte do usuário do SSW e do nome do coletor ("user" e "device" continuam exatos, para os links)
    who: z.string().trim().max(80).optional(),
    dev: z.string().trim().max(60).optional(),
    // gravidades (1 a 4), uma ou várias separadas por vírgula
    sev: z.string().regex(/^[1-4](,[1-4]){0,3}$/).optional(),
    plate: z.string().trim().max(20).optional(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    before: z.string().regex(/^\d{13}_\d{1,19}$/).optional(),
    // paginação por número de página (o painel); `before` continua para quem já usa o cursor
    page: z.coerce.number().int().min(1).max(100_000).optional(),
    size: z.coerce.number().int().min(10).max(100).optional(),
    // "1" = sem as repetições de leitura (volume já lido ou já bipado), na lista, no total e no resumo; o que ficou
    // de fora vem contado em hiddenRead. Sem ele, tudo (como antes).
    hideRead: z.literal("1").optional(),
  });
  app.get("/v1/admin/ops/scan-errors", async (req, reply) => {
    const q = ErrorsQuery.safeParse(req.query);
    if (!q.success) return reply.code(400).send({ error: "invalid_query" });
    const f = q.data;
    const tenantId = tenantOf(req);
    const args: unknown[] = [tenantId];
    const where: string[] = ["s.tenant_id = $1", "s.kind = 'erro'"];
    const add = (sql: string, v: unknown) => {
      args.push(v);
      where.push(sql.replaceAll("?", `$${args.length}`));
    };
    const like = (v: string) => "%" + v.toUpperCase().replace(/[\\%_]/g, (c) => "\\" + c) + "%";
    if (f.user) add("o.ssw_user = ?", f.user);
    if (f.device) add("s.device_id = ?", f.device);
    if (f.who) add("upper(COALESCE(o.ssw_user, '')) LIKE ?", like(f.who));
    if (f.dev) add("upper(d.name) LIKE ?", like(f.dev));
    if (f.plate) add("(upper(o.plate) LIKE ? OR upper(COALESCE(o.real_plate, '')) LIKE ?)", "%" + f.plate.toUpperCase().replace(/[\\%_]/g, (c) => "\\" + c) + "%");
    if (f.from) add(`s.at >= (?::date::timestamp AT TIME ZONE '${TZ}')`, f.from);
    else if (!f.to) where.push("s.at >= now() - interval '7 days'");
    if (f.to) add(`s.at < ((?::date + 1)::timestamp AT TIME ZONE '${TZ}')`, f.to);
    // repetições escondidas: conta quantas são (com os mesmos filtros de período, colaborador, coletor e placa)
    const readAgain = f.hideRead ? { where: [...where, readAgainSql("s.error_key")], args: [...args] } : null;
    if (f.hideRead) where.push("NOT " + readAgainSql("s.error_key"));
    // o resumo por tipo ignora o tipo e a gravidade escolhidos (mostra todos, com o escolhido marcado)
    const base = [...where];
    const baseArgs = [...args];
    if (f.type) add("s.error_key = ?", f.type);
    if (f.sev) where.push(`${severitySql("s.error_key")} IN (${[...new Set(f.sev.split(","))].map(Number).join(",")})`);
    if (f.before) {
      const [ms, id] = f.before.split("_");
      args.push(new Date(Number(ms)), id);
      where.push(`(s.at, s.id) < ($${args.length - 1}, $${args.length}::bigint)`);
    }
    const FROM = "FROM ops_scans s JOIN devices d ON d.id = s.device_id LEFT JOIN ops_operations o ON o.id = s.operation_id";
    const size = f.size ?? 100;
    const page = f.before ? null : (f.page ?? 1);
    const pageArgs = [...args, size + 1, page ? (page - 1) * size : 0];
    const [list, summary, users, devices, count, hidden] = await Promise.all([
      db.query(
        `SELECT s.id, s.at, s.code, s.error, s.error_key, s.read_qty, s.confirmed_at, s.confirmed_by, sh.id AS shot_id, d.id AS device_id, d.name AS device_name,
                o.id AS op_id, o.fn, o.plate, o.real_plate, o.ssw_user, o.branch
         ${FROM} LEFT JOIN ops_scan_shots sh ON sh.device_id = s.device_id AND sh.scan_id = s.scan_id WHERE ${where.join(" AND ")} ORDER BY s.at DESC, s.id DESC
         LIMIT $${pageArgs.length - 1} OFFSET $${pageArgs.length}`,
        pageArgs,
      ),
      db.query<{ key: string; sample: string; n: number; last_at: Date }>(
        `SELECT s.error_key AS key, (array_agg(s.error ORDER BY s.at DESC))[1] AS sample, count(*)::int AS n, max(s.at) AS last_at
         ${FROM} WHERE ${base.join(" AND ")} GROUP BY s.error_key ORDER BY n DESC, last_at DESC LIMIT 50`,
        baseArgs,
      ),
      db.query<{ u: string }>(
        "SELECT DISTINCT ssw_user AS u FROM ops_operations WHERE tenant_id = $1 AND ssw_user IS NOT NULL AND started_at > now() - interval '180 days' ORDER BY 1 LIMIT 500",
        [tenantId],
      ),
      db.query<{ id: string; name: string }>("SELECT id, name FROM devices WHERE tenant_id = $1 AND kind = 'collector' ORDER BY name LIMIT 500", [tenantId]),
      // total com os filtros (sem o cursor): para "página X de Y"
      db.query<{ n: number }>(`SELECT count(*)::int AS n ${FROM} WHERE ${where.filter((w) => !w.startsWith("(s.at, s.id) <")).join(" AND ")}`, f.before ? args.slice(0, -2) : args),
      readAgain ? db.query<{ n: number }>(`SELECT count(*)::int AS n ${FROM} WHERE ${readAgain.where.join(" AND ")}`, readAgain.args) : null,
    ]);
    const rows = list.rows.slice(0, size);
    const last = rows[rows.length - 1];
    return {
      errors: rows.map((x) => ({
        at: x.at,
        code: x.code,
        message: x.error,
        type: x.error_key,
        severity: severityOf(x.error_key),
        // captura da tela com o alerta (erros graves, app 0.5.6+)
        shotId: x.shot_id ?? null,
        // "Confirmar leitura" no alerta (app 0.5.12+)
        confirmed: x.confirmed_at ? { at: x.confirmed_at, by: x.confirmed_by ?? null } : null,
        readQty: x.read_qty === null ? null : Number(x.read_qty),
        device: { id: x.device_id, name: x.device_name },
        operation: x.op_id
          ? { id: x.op_id, fn: x.fn, fnLabel: FN_LABEL[x.fn] ?? x.fn, plate: x.plate, realPlate: x.real_plate, user: x.ssw_user, branch: x.branch }
          : null,
      })),
      next: list.rows.length > size && last ? `${new Date(last.at).getTime()}_${last.id}` : null,
      total: count.rows[0].n,
      hiddenRead: hidden ? hidden.rows[0].n : null,
      page,
      size,
      types: summary.rows.map((t) => ({ type: t.key, message: t.sample, severity: severityOf(t.key), count: t.n, lastAt: t.last_at })),
      users: users.rows.map((u) => u.u),
      devices: devices.rows,
    };
  });

  /**
   * Colaboradores (usuários do SSW) no período: cargas, volumes descarregados, score de assertividade e a tendência
   * contra o período anterior de mesmo tamanho, o coletor mais usado e a última carga.
   * Score = bipagens aceitas ÷ (aceitas + recusadas pelo SSW). Sem bipagem no período, sem score.
   */
  const CollabQuery = z.object({
    days: z.coerce.number().int().refine((n) => [7, 30, 90].includes(n)).default(30),
    q: z.string().trim().max(80).optional(),
  });
  app.get("/v1/admin/ops/collaborators", async (req, reply) => {
    const parsed = CollabQuery.safeParse(req.query);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_query" });
    const { days, q } = parsed.data;
    const tenant = tenantOf(req);
    const like = q ? "%" + q.replace(/[\\%_]/g, (c) => "\\" + c) + "%" : null;
    const r = await db.query(
      `WITH cur AS (
         SELECT ssw_user, count(*)::int AS operations, COALESCE(sum(read_qty), 0) AS read_qty, COALESCE(sum(read_kg), 0) AS read_kg,
                COALESCE(sum(scans), 0)::int AS scans, COALESCE(sum(scan_errors), 0)::int AS errors,
                max(GREATEST(started_at, COALESCE(last_scan_at, started_at))) AS last_at
         FROM ops_operations
         WHERE tenant_id = $1 AND ssw_user IS NOT NULL AND started_at >= now() - make_interval(days => $2)
           AND ($3::text IS NULL OR ssw_user ILIKE $3)
         GROUP BY ssw_user
       ),
       prev AS (
         SELECT ssw_user, COALESCE(sum(scans), 0)::int AS scans, COALESCE(sum(scan_errors), 0)::int AS errors
         FROM ops_operations
         WHERE tenant_id = $1 AND ssw_user IN (SELECT ssw_user FROM cur)
           AND started_at >= now() - make_interval(days => $2 * 2) AND started_at < now() - make_interval(days => $2)
         GROUP BY ssw_user
       ),
       dev AS (
         SELECT DISTINCT ON (o.ssw_user) o.ssw_user, o.device_id, d.name AS device_name
         FROM ops_operations o JOIN devices d ON d.id = o.device_id
         WHERE o.tenant_id = $1 AND o.ssw_user IN (SELECT ssw_user FROM cur) AND o.started_at >= now() - make_interval(days => $2)
         GROUP BY o.ssw_user, o.device_id, d.name
         ORDER BY o.ssw_user, count(*) DESC, max(o.started_at) DESC
       ),
       lastop AS (
         SELECT DISTINCT ON (ssw_user) ssw_user, id, device_id AS op_device_id, plate, real_plate, fn, started_at, ended_at
         FROM ops_operations
         WHERE tenant_id = $1 AND ssw_user IN (SELECT ssw_user FROM cur)
         ORDER BY ssw_user, started_at DESC
       )
       SELECT cur.*, prev.scans AS prev_scans, prev.errors AS prev_errors, dev.device_id, dev.device_name,
              lastop.id AS op_id, lastop.op_device_id, lastop.plate, lastop.real_plate, lastop.fn, lastop.started_at AS op_started_at, lastop.ended_at AS op_ended_at
       FROM cur
       LEFT JOIN prev USING (ssw_user)
       LEFT JOIN dev USING (ssw_user)
       LEFT JOIN lastop USING (ssw_user)
       ORDER BY cur.last_at DESC
       LIMIT 500`,
      [tenant, days, like],
    );
    const score = (ok: number, bad: number) => (ok + bad > 0 ? Math.round((ok / (ok + bad)) * 1000) / 10 : null);
    return {
      days,
      collaborators: r.rows.map((x) => {
        const s = score(x.scans, x.errors);
        const p = x.prev_scans == null ? null : score(x.prev_scans, x.prev_errors);
        const delta = s != null && p != null ? Math.round((s - p) * 10) / 10 : null;
        return {
          user: x.ssw_user,
          lastAt: x.last_at,
          operations: x.operations,
          readQty: Number(x.read_qty),
          readKg: Number(x.read_kg),
          scans: x.scans,
          scanErrors: x.errors,
          score: s,
          previousScore: p,
          // até 1 p.p. de diferença é neutro
          trend: delta == null ? null : delta > 1 ? "up" : delta < -1 ? "down" : "flat",
          trendDelta: delta,
          device: x.device_id ? { id: x.device_id, name: x.device_name } : null,
          lastOperation: x.op_id
            ? { id: x.op_id, deviceId: x.op_device_id, plate: x.real_plate || x.plate, fnLabel: FN_LABEL[x.fn] ?? x.fn, startedAt: x.op_started_at, open: !x.op_ended_at }
            : null,
        };
      }),
    };
  });

  /**
   * Histórico de cargas: da mais nova para a mais antiga, 50 por página (continua com `before`, o cursor da última).
   * Filtros: placa (começo ou parte, sem diferenciar maiúsculas), usuário do SSW, função, situação e período (dias,
   * no fuso da operação, TIME_ZONE).
   */
  /** bipagens e códigos no detalhe da carga: a carga toda para a linha do tempo e o histórico (mesma fonte) */
  const DETAIL_LIMIT = 6000;
  const OpsListQuery = z.object({
    plate: z.string().trim().max(20).optional(),
    user: z.string().trim().max(80).optional(),
    fn: z.string().trim().max(30).optional(),
    // uma situação ou várias separadas por vírgula; "complete" = concluída com tudo bipado, "divergent" = concluída
    // faltando volumes, "stopped" = encerrada sem concluir (interrompida, saiu, trocou de placa ou perdeu o sinal)
    status: z
      .string()
      .regex(/^(open|concluded|complete|divergent|stopped|interrupted|left|replaced|signal_lost)(,(open|concluded|complete|divergent|stopped|interrupted|left|replaced|signal_lost))*$/)
      .max(120)
      .optional(),
    // busca por parte do usuário do SSW (o "user" continua exato, para os links de outras telas)
    who: z.string().trim().max(80).optional(),
    branch: z.string().trim().max(80).optional(),
    // busca por parte do nome do coletor
    device: z.string().trim().max(60).optional(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    before: z.string().regex(/^\d{13}_[0-9a-f-]{36}$/).optional(),
    // cargas com (ou sem) erro de bipagem
    errors: z.enum(["with", "without"]).optional(),
  });
  app.get("/v1/admin/ops/operations", async (req, reply) => {
    const q = OpsListQuery.safeParse(req.query);
    if (!q.success) return reply.code(400).send({ error: "invalid_query" });
    const f = q.data;
    const args: unknown[] = [tenantOf(req)];
    const where: string[] = ["o.tenant_id = $1"];
    const add = (sql: string, v: unknown) => {
      args.push(v);
      where.push(sql.replace("?", `$${args.length}`));
    };
    if (f.plate) {
      args.push("%" + f.plate.toUpperCase().replace(/[\\%_]/g, (c) => "\\" + c) + "%");
      where.push(`(upper(o.plate) LIKE $${args.length} OR upper(COALESCE(o.real_plate, '')) LIKE $${args.length})`);
    }
    if (f.user) add("o.ssw_user = ?", f.user);
    if (f.fn) add("o.fn = ?", f.fn);
    const like = (v: string) => "%" + v.toUpperCase().replace(/[\\%_]/g, (c) => "\\" + c) + "%";
    if (f.status) {
      const STATUS_SQL: Record<string, string> = {
        open: "o.ended_at IS NULL",
        concluded: "o.end_reason = 'concluded'",
        complete: "(o.end_reason = 'concluded' AND o.read_qty >= o.total_qty)",
        divergent: "(o.end_reason = 'concluded' AND o.read_qty < o.total_qty)",
        stopped: "(o.ended_at IS NOT NULL AND o.end_reason <> 'concluded')",
        interrupted: "o.end_reason = 'interrupted'",
        left: "o.end_reason = 'left'",
        replaced: "o.end_reason = 'replaced'",
        signal_lost: "o.end_reason = 'signal_lost'",
      };
      where.push("(" + [...new Set(f.status.split(","))].map((v) => STATUS_SQL[v]).join(" OR ") + ")");
    }
    if (f.who) add("upper(COALESCE(o.ssw_user, '')) LIKE ?", like(f.who));
    if (f.branch) add("o.branch = ?", f.branch);
    if (f.device) add("upper(d.name) LIKE ?", like(f.device));
    if (f.errors === "with") where.push("o.scan_errors > 0");
    else if (f.errors === "without") where.push("o.scan_errors = 0");
    // dia local: a data vira timestamp sem fuso e só então é lida no fuso da operação (date AT TIME ZONE
    // usaria o fuso da sessão do banco, UTC, e deslocava o dia)
    if (f.from) add(`o.started_at >= (?::date::timestamp AT TIME ZONE '${TZ}')`, f.from);
    if (f.to) add(`o.started_at < ((?::date + 1)::timestamp AT TIME ZONE '${TZ}')`, f.to);
    if (f.before) {
      const [ms, id] = f.before.split("_");
      args.push(new Date(Number(ms)), id);
      where.push(`(o.started_at, o.id) < ($${args.length - 1}, $${args.length}::uuid)`);
    }
    const r = await db.query(
      `SELECT o.id, o.device_id, d.name AS device_name, o.fn, o.plate, o.real_plate, o.ssw_user, o.branch, o.units,
              o.started_at, o.ended_at, o.end_reason, o.end_detail, o.total_qty, o.read_qty, o.total_value, o.read_value, o.scans,
              o.scan_interval_sum_ms, o.scan_interval_count, o.scan_errors,
              extract(epoch FROM COALESCE(o.ended_at, now()) - o.started_at)::int AS duration_sec
       FROM ops_operations o JOIN devices d ON d.id = o.device_id
       WHERE ${where.join(" AND ")}
       ORDER BY o.started_at DESC, o.id DESC LIMIT 51`,
      args,
    );
    const rows = r.rows.slice(0, 50);
    const last = rows[rows.length - 1];
    const users = (
      await db.query<{ u: string }>(
        "SELECT DISTINCT ssw_user AS u FROM ops_operations WHERE tenant_id = $1 AND ssw_user IS NOT NULL AND started_at > now() - interval '180 days' ORDER BY 1 LIMIT 500",
        [tenantOf(req)],
      )
    ).rows.map((x) => x.u);
    const branches = (
      await db.query<{ b: string }>(
        "SELECT DISTINCT branch AS b FROM ops_operations WHERE tenant_id = $1 AND branch IS NOT NULL AND started_at > now() - interval '180 days' ORDER BY 1 LIMIT 200",
        [tenantOf(req)],
      )
    ).rows.map((x) => x.b);
    return {
      operations: rows.map((o) => ({
        id: o.id,
        device: { id: o.device_id, name: o.device_name },
        fn: o.fn,
        fnLabel: FN_LABEL[o.fn] ?? o.fn,
        plate: o.plate,
        realPlate: o.real_plate,
        user: o.ssw_user,
        branch: o.branch,
        units: o.units ?? [],
        startedAt: o.started_at,
        endedAt: o.ended_at,
        endReason: o.end_reason,
        endDetail: o.end_detail,
        durationSec: o.duration_sec,
        totalQty: Number(o.total_qty),
        readQty: Number(o.read_qty),
        totalValue: Number(o.total_value),
        readValue: Number(o.read_value),
        scans: o.scans,
        scanErrors: o.scan_errors,
        avgSecPerVolume: Number(o.scan_interval_count) > 0 ? Math.round(Number(o.scan_interval_sum_ms) / Number(o.scan_interval_count) / 100) / 10 : null,
      })),
      next: r.rows.length > 50 && last ? `${new Date(last.started_at).getTime()}_${last.id}` : null,
      users,
      branches,
      functions: Object.entries(FN_LABEL).map(([value, label]) => ({ value, label })),
    };
  });

  /**
   * Relatórios (tela /reports): indicadores do período (7, 30 ou 90 dias, no fuso da operação) comparados ao período
   * anterior de mesmo tamanho, opcionalmente de uma unidade. Definições em opsReports.ts.
   */
  app.get("/v1/admin/ops/reports", async (req, reply) => {
    const q = ReportQuery.safeParse(req.query);
    if (!q.success) return reply.code(400).send({ error: "invalid_query" });
    return buildReport(db, TZ, tenantOf(req), { days: q.data.days as (typeof REPORT_DAYS)[number], branch: q.data.branch ?? null });
  });

  /** Turnos da operação (usados em Relatórios). Só administradores mudam. */
  app.get("/v1/admin/ops/shifts", async (req) => {
    const r = await db.query<{ shifts: Shift[] }>("SELECT shifts FROM ops_settings WHERE tenant_id = $1", [tenantOf(req)]);
    return { shifts: r.rows[0]?.shifts ?? DEFAULT_SHIFTS };
  });
  app.put("/v1/admin/ops/shifts", async (req, reply) => {
    if (req.admin?.role !== "admin") return reply.code(403).send({ error: "forbidden", message: "só administradores" });
    const b = z.object({ shifts: Shifts }).safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: "invalid_body", message: b.error.issues[0]?.message });
    const shifts = [...b.data.shifts].sort((x, y) => x.start - y.start);
    await db.query("UPDATE ops_settings SET shifts = $2::jsonb, updated_at = now() WHERE tenant_id = $1", [tenantOf(req), JSON.stringify(shifts)]);
    await audit(db, req, "ops_shifts_update", { adminId: req.admin!.id, details: { shifts } });
    return { ok: true, shifts };
  });

  /** Chave geral da leitura do SSW e quantos coletores leem agora. */
  app.get("/v1/admin/ops/settings", async (req) => {
    const r = (
      await db.query(
        `SELECT (SELECT reader_all FROM ops_settings WHERE tenant_id = $1) AS reader_all, count(*)::int AS total,
                (count(*) FILTER (WHERE ${OPS_READER_ON_SQL}))::int AS reading,
                (count(*) FILTER (WHERE d.ops_reader IS NOT NULL))::int AS custom
         FROM devices d WHERE d.tenant_id = $1`,
        [tenantOf(req)],
      )
    ).rows[0];
    return { readerAll: r.reader_all === true, devices: { total: r.total, reading: r.reading, custom: r.custom } };
  });

  /** Liga a leitura em todos os coletores (menos os desligados um a um) ou volta para só o piloto. Só administradores. */
  app.put("/v1/admin/ops/settings", async (req, reply) => {
    if (req.admin?.role !== "admin") return reply.code(403).send({ error: "forbidden", message: "só administradores" });
    const body = z.object({ readerAll: z.boolean() }).safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "invalid_body" });
    const r = await db.query(
      `UPDATE ops_settings s SET reader_all = $1, updated_at = now()
       FROM (SELECT tenant_id, reader_all AS before FROM ops_settings WHERE tenant_id = $2 FOR UPDATE) o
       WHERE s.tenant_id = o.tenant_id RETURNING o.before`,
      [body.data.readerAll, tenantOf(req)],
    );
    if (r.rows[0]?.before !== body.data.readerAll) {
      await audit(db, req, body.data.readerAll ? "ops_reader_all_on" : "ops_reader_all_off", { adminId: req.admin!.id });
      // os coletores que seguem a chave geral ficam sabendo na hora
      const ids = (await db.query<{ id: string }>("SELECT id FROM devices WHERE tenant_id = $1 AND ops_reader IS NULL", [tenantOf(req)])).rows.map((d) => d.id);
      waker.wake(ids);
    }
    return { ok: true };
  });

  /** Captura da tela com o alerta de erro (JPEG). */
  app.get("/v1/admin/ops/shots/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!z.uuid().safeParse(id).success) return reply.code(404).send({ error: "not_found" });
    const s = (await db.query("SELECT mime, data FROM ops_scan_shots WHERE id = $1 AND tenant_id = $2", [id, tenantOf(req)])).rows[0];
    if (!s) return reply.code(404).send({ error: "not_found" });
    reply.header("content-type", s.mime);
    reply.header("cache-control", "private, max-age=86400");
    return reply.send(s.data);
  });

  app.get("/v1/admin/ops/cards", async (req) => ({ cards: await allCards(db, tenantOf(req)), serverTime: Date.now() }));

  app.post("/v1/admin/ops/stream-ticket", async (req) => ({
    ...live.issueTicket(req.admin!.id, req.admin!.sessionId, tenantOf(req)),
    url: `${config.publicUrl}/v1/ops/stream`,
  }));

  /** Detalhe: operação atual (ou ?op=), bipagens com intervalo, cargas de hoje e tempo do colaborador na função hoje. */
  app.get("/v1/admin/ops/devices/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const { op: opParam } = req.query as { op?: string };
    if (!z.uuid().safeParse(id).success || (opParam && !z.uuid().safeParse(opParam).success)) return reply.code(404).send({ error: "not_found" });
    const tenantId = tenantOf(req);
    const device = (await db.query("SELECT id, name FROM devices WHERE id = $1 AND tenant_id = $2", [id, tenantId])).rows[0];
    if (!device) return reply.code(404).send({ error: "not_found" });

    const op = (
      await db.query(
        opParam
          ? "SELECT * FROM ops_operations WHERE id = $2 AND device_id = $1"
          : "SELECT * FROM ops_operations WHERE device_id = $1 ORDER BY (ended_at IS NULL) DESC, started_at DESC LIMIT 1",
        opParam ? [id, opParam] : [id],
      )
    ).rows[0];

    // bipagens: cada aumento de "lidos", com o intervalo desde o aumento anterior (eventos ou gráfico guardado na carga)
    const scans = op ? scansFromCurve(await loadCurve(db, op)) : [];
    // códigos de barras lidos na tela (0.5.2), do mais novo para o mais antigo
    const codes = op
      ? (
          await db.query(
            `SELECT s.at, s.code, s.kind, s.read_qty, s.error, sh.id AS shot_id FROM ops_scans s LEFT JOIN ops_scan_shots sh ON sh.device_id = s.device_id AND sh.scan_id = s.scan_id
             WHERE s.operation_id = $1 ORDER BY s.at DESC, s.id DESC LIMIT ${DETAIL_LIMIT}`,
            [op.id],
          )
        ).rows.map((r) => ({ at: r.at, code: r.code, kind: r.kind, error: r.error, shotId: r.shot_id ?? null, readQty: r.read_qty === null ? null : Number(r.read_qty) }))
      : [];

    const today = (
      await db.query(
        `SELECT id, fn, plate, ssw_user, started_at, ended_at, end_reason, total_qty, read_qty, total_value, scans,
                extract(epoch FROM COALESCE(ended_at, now()) - started_at)::int AS duration_sec
         FROM ops_operations
         WHERE device_id = $1 AND started_at >= (date_trunc('day', now() AT TIME ZONE '${TZ}') AT TIME ZONE '${TZ}')
         ORDER BY started_at DESC LIMIT 100`,
        [id],
      )
    ).rows.map((o) => ({
      id: o.id,
      fn: o.fn,
      fnLabel: FN_LABEL[o.fn] ?? o.fn,
      plate: o.plate,
      user: o.ssw_user,
      startedAt: o.started_at,
      endedAt: o.ended_at,
      endReason: o.end_reason,
      durationSec: o.duration_sec,
      totalQty: Number(o.total_qty),
      readQty: Number(o.read_qty),
      totalValue: Number(o.total_value),
      scans: o.scans,
    }));

    // tempo do colaborador nesta função hoje (todas as cargas dele nessa função, em qualquer coletor)
    let functionTimeTodaySec: number | null = null;
    if (op?.ssw_user) {
      functionTimeTodaySec = Number(
        (
          await db.query(
            `SELECT COALESCE(sum(extract(epoch FROM COALESCE(ended_at, now()) - started_at)), 0)::int AS s FROM ops_operations
             WHERE tenant_id = $3 AND ssw_user = $1 AND fn = $2 AND started_at >= (date_trunc('day', now() AT TIME ZONE '${TZ}') AT TIME ZONE '${TZ}')`,
            [op.ssw_user, op.fn, tenantId],
          )
        ).rows[0].s,
      );
    }

    return {
      device,
      card: await deviceCard(db, tenantId, id),
      operation: op
        ? {
            id: op.id,
            fn: op.fn,
            fnLabel: FN_LABEL[op.fn] ?? op.fn,
            plate: op.plate,
            realPlate: op.real_plate,
            units: op.units ?? [],
            user: op.ssw_user,
            domain: op.domain,
            branch: op.branch,
            startedAt: op.started_at,
            endedAt: op.ended_at,
            endReason: op.end_reason,
            endDetail: op.end_detail,
            scans: op.scans,
            scanErrors: op.scan_errors,
            firstScanAt: op.first_scan_at,
            lastScanAt: op.last_scan_at,
            ...opMetrics(op),
          }
        : null,
      scans: scans.reverse().slice(0, DETAIL_LIMIT),
      codes,
      today,
      functionTimeTodaySec,
      serverTime: Date.now(),
    };
  });
}

const MAX_STREAMS_PER_ADMIN = 10;
const MAX_STREAMS_PER_TENANT = 100;
const MAX_STREAMS = 300;
const PING_MS = 15_000;
const SESSION_CHECK_MS = 60_000;

/** Conexão ao vivo (SSE), aberta pelo navegador direto na API com o ingresso. */
export async function opsStreamRoutes(app: FastifyInstance, opts: { db: Db; config: Config; live: OpsLive }) {
  const { db, config, live } = opts;
  const perAdmin = new Map<string, number>();
  const perTenant = new Map<string, number>();
  let total = 0;
  const open = new Set<import("node:http").ServerResponse>();
  // ao desligar a API: fecha as conexões abertas (senão o desligamento espera por elas)
  app.addHook("preClose", async () => {
    for (const r of open) r.end();
  });

  app.get("/v1/ops/stream", { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (req, reply) => {
    const origin = req.headers.origin;
    const cors: Record<string, string> = origin && config.panelOrigins.includes(origin) ? { "access-control-allow-origin": origin, vary: "origin" } : {};
    const { ticket } = req.query as { ticket?: string };
    const t = typeof ticket === "string" && ticket.length < 200 ? live.takeTicket(ticket) : null;
    if (!t) return reply.code(401).headers(cors).send({ error: "unauthorized" });
    const sessionOk = async () =>
      !!(
        await db.query(
          `SELECT 1 FROM sessions s JOIN admins a ON a.id = s.admin_id
           WHERE s.id = $1 AND s.stage = 'full' AND s.expires_at > now() AND a.disabled_at IS NULL`,
          [t.sessionId],
        )
      ).rowCount;
    if (!(await sessionOk())) return reply.code(401).headers(cors).send({ error: "unauthorized" });
    // banco (RLS): a conexão ao vivo vê só a empresa do ingresso
    setTenant(t.tenantId);
    if (total >= MAX_STREAMS || (perAdmin.get(t.adminId) ?? 0) >= MAX_STREAMS_PER_ADMIN || (perTenant.get(t.tenantId) ?? 0) >= MAX_STREAMS_PER_TENANT) {
      return reply.code(429).headers(cors).send({ error: "too_many_streams", message: "muitas telas abertas" });
    }

    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      ...cors,
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    });
    total++;
    open.add(res);
    perAdmin.set(t.adminId, (perAdmin.get(t.adminId) ?? 0) + 1);
    perTenant.set(t.tenantId, (perTenant.get(t.tenantId) ?? 0) + 1);
    const send = (event: string, data: unknown) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    // o navegador reconecta em 2 s se cair (com ingresso novo, pedido pela tela)
    res.write("retry: 2000\n\n");
    send("snapshot", { cards: await allCards(db, t.tenantId), serverTime: Date.now() });

    // só os coletores da empresa do ingresso
    const onCard = (card: unknown, tenantId: string) => {
      if (tenantId === t.tenantId) send("card", card);
    };
    const onRemoved = (deviceId: string, tenantId: string) => {
      if (tenantId === t.tenantId) send("removed", { deviceId });
    };
    live.on("card", onCard);
    live.on("removed", onRemoved);
    const ping = setInterval(() => send("ping", { serverTime: Date.now() }), PING_MS);
    // a tela aberta conta como uso da sessão (TV de acompanhamento); sessão encerrada/expirada fecha a conexão
    const check = setInterval(async () => {
      try {
        if (!(await sessionOk())) {
          send("end", { reason: "session" });
          res.end();
          return;
        }
        await db.query("UPDATE sessions SET last_used_at = now() WHERE id = $1", [t.sessionId]);
      } catch {
        /* banco fora: tenta na próxima */
      }
    }, SESSION_CHECK_MS);

    let closed = false;
    const cleanup = () => {
      if (closed) return;
      closed = true;
      open.delete(res);
      clearInterval(ping);
      clearInterval(check);
      live.off("card", onCard);
      live.off("removed", onRemoved);
      total--;
      const left = (perAdmin.get(t.adminId) ?? 1) - 1;
      if (left > 0) perAdmin.set(t.adminId, left);
      else perAdmin.delete(t.adminId);
      const leftT = (perTenant.get(t.tenantId) ?? 1) - 1;
      if (leftT > 0) perTenant.set(t.tenantId, leftT);
      else perTenant.delete(t.tenantId);
    };
    res.on("close", cleanup);
    res.on("error", cleanup);
  });
}
