import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyRetention } from "../src/retention.js";
import { inSchedule, localParts } from "../src/routeHistory.js";
import { info, setupApi } from "./helpers.js";

let t: Awaited<ReturnType<typeof setupApi>>;
beforeAll(async () => {
  t = await setupApi();
});
afterAll(async () => t?.close());

const TZ = "America/Sao_Paulo";
// sábado, 21/12/2026, no horário de Brasília (UTC−3)
const at = (iso: string) => new Date(`${iso}-03:00`).getTime();

describe("expediente da gravação (inSchedule)", () => {
  const week = { on: true, days: [1, 2, 3, 4, 5], start: 8 * 60, end: 18 * 60, tz: TZ };
  it("dia e horário no fuso da operação", () => {
    expect(localParts(at("2026-12-21T09:30:00"), TZ)).toEqual({ weekday: 1, minute: 570 });
    expect(inSchedule(at("2026-12-21T08:00:00"), week)).toBe(true);
    expect(inSchedule(at("2026-12-21T07:59:00"), week)).toBe(false);
    expect(inSchedule(at("2026-12-21T18:00:00"), week)).toBe(false);
    expect(inSchedule(at("2026-12-20T10:00:00"), week)).toBe(false); // domingo
    expect(inSchedule(at("2026-12-21T10:00:00"), { ...week, on: false })).toBe(false);
  });
  it("horário que passa da meia-noite conta no dia em que começou", () => {
    const night = { on: true, days: [6], start: 22 * 60, end: 6 * 60, tz: TZ };
    expect(inSchedule(at("2026-12-26T23:00:00"), night)).toBe(true); // sábado 23h
    expect(inSchedule(at("2026-12-27T03:00:00"), night)).toBe(true); // domingo 03h, da noite de sábado
    expect(inSchedule(at("2026-12-27T23:00:00"), night)).toBe(false); // domingo 23h
    expect(inSchedule(at("2026-12-26T03:00:00"), night)).toBe(false); // sábado 03h, da noite de sexta
  });
});

describe("histórico de rotas", () => {
  const enroll = async (kind: "phone" | "collector", serial: string) => {
    const code = (await t.api("POST", "/v1/admin/enrollments", { name: `Rota ${serial}`, kind })).json;
    return (await t.api("POST", "/v1/device/enroll", { code: code.code, info: info(serial) }, "")).json as { deviceId: string; token: string };
  };
  const allDay = { on: true, days: [0, 1, 2, 3, 4, 5, 6], start: 0, end: 1440 };

  it("celular recebe o expediente e grava os pontos; repetidos não duplicam", async () => {
    expect((await t.api("PUT", "/v1/admin/route-settings", allDay)).status).toBe(200);
    const dev = await enroll("phone", "ROTA1");
    const now = Date.now();
    const route = [
      { t: now - 120_000, lat: -15.6, lon: -56.1, acc: 8, spd: 12.5 },
      { t: now - 105_000, lat: -15.601, lon: -56.101, acc: null },
    ];
    const r = (await t.api("POST", "/v1/device/checkin", { route }, dev.token)).json;
    expect(r.route).toMatchObject({ on: true, days: [0, 1, 2, 3, 4, 5, 6], start: 0, end: 1440 });
    expect(r.routeUpTo).toBe(now - 105_000);
    // reenvio (a confirmação não chegou): sem duplicar
    await t.api("POST", "/v1/device/checkin", { route }, dev.token);

    const days = (await t.api("GET", `/v1/admin/devices/${dev.deviceId}/route`)).json;
    expect(days.days).toHaveLength(1);
    expect(days.days[0].points).toBe(2);
    const day = (await t.api("GET", `/v1/admin/devices/${dev.deviceId}/route?date=${days.days[0].date}`)).json;
    expect(day.points).toEqual([
      [now - 120_000, -15.6, -56.1, 8, 12.5],
      [now - 105_000, -15.601, -56.101, null, null],
    ]);
    expect((await t.api("GET", `/v1/admin/devices/${dev.deviceId}/route?date=ontem`)).status).toBe(400);
  });

  it("fora do expediente, desligado, no futuro ou de coletor: confirma e descarta", async () => {
    const phone = await enroll("phone", "ROTA2");
    const now = Date.now();
    await t.api("PUT", "/v1/admin/route-settings", { ...allDay, on: false });
    const off = (await t.api("POST", "/v1/device/checkin", { route: [{ t: now - 60_000, lat: 1, lon: 1 }] }, phone.token)).json;
    expect(off.route.on).toBe(false);
    expect(off.routeUpTo).toBe(now - 60_000);

    await t.api("PUT", "/v1/admin/route-settings", allDay);
    await t.api("POST", "/v1/device/checkin", { route: [{ t: now + 3_600_000, lat: 1, lon: 1 }] }, phone.token);
    const col = await enroll("collector", "ROTA3");
    const c = (await t.api("POST", "/v1/device/checkin", { route: [{ t: now - 60_000, lat: 1, lon: 1 }] }, col.token)).json;
    expect(c.route).toBeNull();
    const n = await t.db.query("SELECT count(*)::int AS n FROM device_route_points WHERE device_id = ANY($1::uuid[])", [[phone.deviceId, col.deviceId]]);
    expect(n.rows[0].n).toBe(0);
  });

  it("expediente: validação e registro na trilha", async () => {
    expect((await t.api("PUT", "/v1/admin/route-settings", { on: true, days: [], start: 360, end: 1320 })).status).toBe(400);
    expect((await t.api("PUT", "/v1/admin/route-settings", { on: true, days: [1], start: 360, end: 360 })).status).toBe(400);
    const ok = await t.api("PUT", "/v1/admin/route-settings", { on: true, days: [5, 1, 1], start: 360, end: 1320 });
    expect(ok.json).toMatchObject({ on: true, days: [1, 5], start: 360, end: 1320 });
    const audit = await t.db.query("SELECT details FROM auth_events WHERE event = 'route_settings_update' ORDER BY id DESC LIMIT 1");
    expect(audit.rows[0].details).toMatchObject({ days: [1, 5] });
    await t.api("PUT", "/v1/admin/route-settings", allDay);
  });

  it("guarda de 30 dias", async () => {
    const dev = await enroll("phone", "ROTA4");
    const tenant = (await t.db.query("SELECT tenant_id FROM devices WHERE id = $1", [dev.deviceId])).rows[0].tenant_id;
    await t.db.query(
      `INSERT INTO device_route_points (tenant_id, device_id, at, lat, lon) VALUES ($1, $2, now() - interval '31 days', 1, 1), ($1, $2, now() - interval '29 days', 1, 1)`,
      [tenant, dev.deviceId],
    );
    const r = await applyRetention(t.db, { operationIdentifiedDays: 365, screenshotDays: 7, commandDays: 180, authEventDays: 365, authUnknownDays: 30, adminDisabledDays: 365, routeDays: 30 });
    expect(r.routePoints).toBe(1);
    const left = await t.db.query("SELECT count(*)::int AS n FROM device_route_points WHERE device_id = $1", [dev.deviceId]);
    expect(left.rows[0].n).toBe(1);
  });

  it("número do chip digitado no painel", async () => {
    const dev = await enroll("phone", "ROTA5");
    const get = async () => (await t.api("GET", `/v1/admin/devices/${dev.deviceId}`)).json;
    expect((await get()).phoneNumber).toBeNull();
    expect((await t.api("PATCH", `/v1/admin/devices/${dev.deviceId}`, { phoneNumber: " (65)  99999-0000 " })).status).toBe(200);
    expect((await get()).phoneNumber).toBe("(65) 99999-0000");
    expect((await t.api("PATCH", `/v1/admin/devices/${dev.deviceId}`, { phoneNumber: "abc" })).status).toBe(400);
    expect((await t.api("PATCH", `/v1/admin/devices/${dev.deviceId}`, { phoneNumber: "" })).status).toBe(200);
    expect((await get()).phoneNumber).toBeNull();
  });
});
