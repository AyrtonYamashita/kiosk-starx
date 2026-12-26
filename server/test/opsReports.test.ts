import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { shiftOf, shiftRanges } from "../src/opsReports.js";
import { info, setupApi } from "./helpers.js";

let t: Awaited<ReturnType<typeof setupApi>>;
let deviceId: string;
let tenantId: string;

const H = 3600_000;
const MIN = 60_000;

/** Carga direto no banco (os relatórios só leem): início há `ago` ms, `dur` ms de duração. */
async function load(o: {
  user?: string | null;
  ago: number;
  dur?: number | null;
  reason?: string | null;
  detail?: string | null;
  scans?: number;
  errors?: number;
  branch?: string;
  intervalMs?: number;
}) {
  const started = new Date(Date.now() - o.ago);
  const ended = o.dur == null ? null : new Date(started.getTime() + o.dur);
  const scans = o.scans ?? 0;
  const r = await t.db.query(
    `INSERT INTO ops_operations (tenant_id, device_id, fn, plate, ssw_user, branch, started_at, ended_at, end_reason, end_detail,
       scans, scan_errors, scan_interval_sum_ms, scan_interval_count, read_qty, total_qty, last_scan_at)
     VALUES ($1, $2, 'coleta', 'ABC1D23', $3, $4, $5, $6, $7, $8, $9::int, $10, $11, $12, $9::numeric, $9::numeric, $6) RETURNING id`,
    [
      tenantId,
      deviceId,
      o.user === undefined ? "ana" : o.user,
      o.branch ?? "CGB",
      started,
      ended,
      ended ? (o.reason ?? "concluded") : null,
      o.detail ?? null,
      scans,
      o.errors ?? 0,
      (o.intervalMs ?? 0) * Math.max(0, scans - 1),
      Math.max(0, scans - 1),
    ],
  );
  return { id: r.rows[0].id as string, started };
}

async function scan(opId: string, at: Date, kind: "lido" | "erro", error?: string) {
  await t.db.query(
    `INSERT INTO ops_scans (tenant_id, device_id, operation_id, scan_id, at, code, kind, error, error_key)
     VALUES ($1, $2, $3, $4, $5, '123', $6, $7, $8)`,
    [tenantId, deviceId, opId, "s" + Math.random().toString(36).slice(2, 12), at, kind, error ?? null, error ? error.toLowerCase() : null],
  );
}

beforeAll(async () => {
  t = await setupApi();
  const code = (await t.api("POST", "/v1/admin/enrollments", { name: "Relatórios" })).json.code;
  deviceId = (await t.api("POST", "/v1/device/enroll", { code, info: info("REP1") }, "")).json.deviceId;
  tenantId = (await t.db.query("SELECT tenant_id FROM devices WHERE id = $1", [deviceId])).rows[0].tenant_id;
});
beforeEach(async () => {
  await t.db.query("DELETE FROM ops_scans");
  await t.db.query("DELETE FROM ops_operations");
});
afterAll(async () => t?.close());

describe("turnos", () => {
  it("cada turno vai até o começo do próximo; antes do primeiro é o último (da véspera)", () => {
    const s = [
      { name: "Tarde", start: 840 },
      { name: "Manhã", start: 360 },
      { name: "Noite", start: 1320 },
    ];
    expect(shiftRanges(s).map((x) => [x.name, x.start, x.end])).toEqual([
      ["Manhã", 360, 840],
      ["Tarde", 840, 1320],
      ["Noite", 1320, 360],
    ]);
    const r = shiftRanges(s);
    expect(r[shiftOf(359, r)].name).toBe("Noite");
    expect(r[shiftOf(360, r)].name).toBe("Manhã");
    expect(r[shiftOf(1000, r)].name).toBe("Tarde");
    expect(r[shiftOf(1439, r)].name).toBe("Noite");
  });

  it("padrão Manhã/Tarde/Noite; administrador muda; inválido recusa", async () => {
    expect((await t.api("GET", "/v1/admin/ops/shifts")).json.shifts.map((s: { name: string }) => s.name)).toEqual(["Manhã", "Tarde", "Noite"]);
    const bad = await t.api("PUT", "/v1/admin/ops/shifts", { shifts: [{ name: "A", start: 60 }, { name: "B", start: 60 }] });
    expect(bad.status).toBe(400);
    const ok = await t.api("PUT", "/v1/admin/ops/shifts", { shifts: [{ name: "Dia", start: 420 }, { name: "Noite", start: 1140 }] });
    expect(ok.status).toBe(200);
    const rep = (await t.api("GET", "/v1/admin/ops/reports?days=7")).json;
    expect(rep.shifts.map((s: { name: string; start: number; end: number }) => [s.name, s.start, s.end])).toEqual([
      ["Dia", 420, 1140],
      ["Noite", 1140, 420],
    ]);
    await t.api("PUT", "/v1/admin/ops/shifts", { shifts: [{ name: "Manhã", start: 360 }, { name: "Tarde", start: 840 }, { name: "Noite", start: 1320 }] });
  });
});

describe("relatório do período", () => {
  it("resumo, comparação com o período anterior, colaboradores, erros, paradas e unidades", async () => {
    // período atual (últimos 7 dias): ana 2 concluídas (30 e 60 min), bia 1 concluída (90 min) + 1 interrompida
    const a1 = await load({ user: "ana", ago: 2 * H, dur: 30 * MIN, scans: 100, errors: 0, intervalMs: 4000 });
    await load({ user: "ana", ago: 5 * H, dur: 60 * MIN, scans: 200, errors: 2, intervalMs: 5000 });
    const b1 = await load({ user: "bia", ago: 3 * H, dur: 90 * MIN, scans: 90, errors: 10, intervalMs: 10_000, branch: "OTI" });
    await load({ user: "bia", ago: 4 * H, dur: 10 * MIN, reason: "signal_lost", detail: "desligado", scans: 5 });
    // anonimizado: entra nos totais, fora da lista
    await load({ user: null, ago: 6 * H, dur: 20 * MIN, scans: 10 });
    // período anterior (8 a 14 dias atrás): 1 concluída
    await load({ user: "ana", ago: 10 * 24 * H, dur: 40 * MIN, scans: 50 });
    // fora dos dois períodos
    await load({ user: "ana", ago: 30 * 24 * H, dur: 40 * MIN, scans: 999 });

    for (let i = 0; i < 3; i++) await scan(b1.id, new Date(b1.started.getTime() + i * MIN), "erro", "Volume já bipado");
    await scan(a1.id, new Date(a1.started.getTime() + MIN), "erro", "Etiqueta ilegível");
    await scan(a1.id, new Date(a1.started.getTime() + 2 * MIN), "lido");

    const r = await t.api("GET", "/v1/admin/ops/reports?days=7");
    expect(r.status).toBe(200);
    const rep = r.json;

    expect(rep.summary.current).toMatchObject({ started: 5, concluded: 4, stopped: 1, withErrors: 2, volumes: 405, scanErrors: 12 });
    expect(rep.summary.current.avgLoadSec).toBeCloseTo(((30 + 60 + 90 + 20) / 4) * 60, 0);
    expect(rep.summary.current.errorLoadsPct).toBeCloseTo(40, 5);
    expect(rep.summary.current.okScansPct).toBeCloseTo((405 / 417) * 100, 5);
    expect(rep.summary.previous).toMatchObject({ started: 1, concluded: 1, volumes: 50 });

    const users = rep.collaborators.map((c: { user: string }) => c.user);
    expect(users.sort()).toEqual(["ana", "bia"]);
    const ana = rep.collaborators.find((c: { user: string }) => c.user === "ana");
    expect(ana).toMatchObject({ operations: 2, concluded: 2, volumes: 300, scanErrors: 2 });
    expect(ana.avgLoadSec).toBeCloseTo(45 * 60, 0);
    expect(ana.volumesPerHour).toBeCloseTo(300 / 1.5, 5);
    // (99 × 4 s + 199 × 5 s) ÷ 298 intervalos
    expect(ana.avgIntervalSec).toBeCloseTo((99 * 4 + 199 * 5) / 298, 5);
    // lista do mais rápido para o mais lento (tempo médio por carga)
    expect(users[0]).toBe("ana");

    expect(rep.highlights.mostActive.user).toBe("ana");
    // ninguém com 5 cargas: sem "mais eficiente"; "menos erros" também precisa de 10 cargas
    expect(rep.highlights.mostEfficient).toBeNull();
    expect(rep.highlights.fewestErrors).toBeNull();
    expect(rep.highlights.fastest.user).toBe("ana");

    expect(rep.errors.total).toBe(4);
    expect(rep.errors.top[0]).toMatchObject({ message: "Volume já bipado", count: 3 });
    expect(rep.errors.weekly.reduce((a: number, w: { started: number }) => a + w.started, 0)).toBe(5);

    expect(rep.stops).toMatchObject({ started: 5, stopped: 1 });
    expect(rep.stops.reasons).toEqual([{ reason: "desligado", label: "Coletor desligado", count: 1 }]);

    expect(rep.units.map((u: { branch: string }) => u.branch)).toEqual(["OTI", "CGB"]);
    expect(rep.branches).toEqual(["CGB", "OTI"]);
    expect(rep.devices[0]).toMatchObject({ id: deviceId, errors: 12 });

    // movimento: 1 volume lido (segunda = linha 0)
    expect(rep.heatmap.flat().reduce((a: number, b: number) => a + b, 0)).toBe(1);

    // filtro por unidade vale para tudo
    const oti = (await t.api("GET", "/v1/admin/ops/reports?days=7&branch=OTI")).json;
    expect(oti.summary.current).toMatchObject({ started: 1, volumes: 90 });
    expect(oti.errors.total).toBe(3);
    expect(oti.collaborators.map((c: { user: string }) => c.user)).toEqual(["bia"]);
  });

  it("recusa período fora de 7, 30 e 90 dias", async () => {
    expect((await t.api("GET", "/v1/admin/ops/reports?days=12")).status).toBe(400);
  });
});

describe("Consultar carga por CTRC", () => {
  it("acha o CTRC nas mensagens de erro do SSW, com ou sem traço e sem diferenciar maiúsculas", async () => {
    const op = await load({ user: "ana", ago: H, dur: 10 * MIN, scans: 1, errors: 1 });
    await scan(op.id, new Date(op.started.getTime() + MIN), "erro", "Este volume é do CTRC CGB389898-9, em carregamento na placa P9X");
    await scan(op.id, new Date(op.started.getTime() + 2 * MIN), "erro", "Este volume é do CTRC CGB111111-1");
    for (const q of ["CGB389898-9", "cgb3898989", "CGB389898"]) {
      const r = await t.api("GET", `/v1/admin/ops/scans?code=${encodeURIComponent(q)}`);
      expect(r.status).toBe(200);
      expect(r.json.results.map((x: { error: string }) => x.error)).toEqual(["Este volume é do CTRC CGB389898-9, em carregamento na placa P9X"]);
      expect(r.json.results[0].operation.id).toBe(op.id);
    }
    // o número do CTRC sozinho (inteiro, com traço ou o começo) e "CTRC 123" também acham
    for (const q of ["389898", "3898989", "389898-9", "CTRC CGB389898-9"]) {
      const r = (await t.api("GET", `/v1/admin/ops/scans?code=${encodeURIComponent(q)}`)).json;
      expect(r.results.map((x: { error: string }) => x.error)).toEqual(["Este volume é do CTRC CGB389898-9, em carregamento na placa P9X"]);
    }
    await scan(op.id, new Date(op.started.getTime() + 3 * MIN), "erro", "CTRC 4821937 não pertence a este manifesto");
    for (const q of ["4821937", "CTRC 4821937", "ctrc4821937"]) {
      const r = (await t.api("GET", `/v1/admin/ops/scans?code=${encodeURIComponent(q)}`)).json;
      expect(r.results.map((x: { error: string }) => x.error)).toEqual(["CTRC 4821937 não pertence a este manifesto"]);
    }
    // mensagens sem número de CTRC não entram por acaso
    expect((await t.api("GET", "/v1/admin/ops/scans?code=CTRC")).json.results).toEqual([]);
  });
});
