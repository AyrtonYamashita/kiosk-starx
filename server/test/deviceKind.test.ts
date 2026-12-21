import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { info, setupApi } from "./helpers.js";

let t: Awaited<ReturnType<typeof setupApi>>;
beforeAll(async () => {
  t = await setupApi();
});
afterAll(async () => t?.close());

const enroll = async (kind: string | undefined, serial: string) => {
  const code = (await t.api("POST", "/v1/admin/enrollments", { name: `Código ${serial}`, ...(kind ? { kind } : {}) })).json;
  const dev = (await t.api("POST", "/v1/device/enroll", { code: code.code, info: info(serial) }, "")).json;
  return { code, dev };
};

describe("coletores e celulares", () => {
  it("o código de cadastro leva o tipo; sem tipo é coletor", async () => {
    const c = await enroll(undefined, "KIND1");
    expect(c.code.kind).toBe("collector");
    const p = await enroll("phone", "KIND2");
    expect(p.code.kind).toBe("phone");
    const list = (await t.api("GET", "/v1/admin/devices")).json.devices;
    expect(list.find((d: { id: string }) => d.id === c.dev.deviceId).kind).toBe("collector");
    expect(list.find((d: { id: string }) => d.id === p.dev.deviceId)).toMatchObject({ kind: "phone", assignee: null });
    expect((await t.api("POST", "/v1/admin/enrollments", { name: "X", kind: "tablet" })).status).toBe(400);
  });

  it("dados móveis: a lista leva geração, nível e operadora; app antigo fica sem", async () => {
    const { dev } = await enroll("phone", "KIND4G");
    const cellular = { generation: "4G", level: 3, dbm: -97, operator: "VIVO", roaming: false };
    const send = (network: unknown) => t.api("POST", "/v1/device/checkin", { info: { ...info("KIND4G"), network } }, dev.token);
    const row = async () => (await t.api("GET", "/v1/admin/devices")).json.devices.find((d: { id: string }) => d.id === dev.deviceId);
    expect((await send({ type: "cellular", wifi: null, cellular, ipAddresses: [] })).status).toBe(200);
    expect((await row()).network).toMatchObject({ type: "cellular", rssi: null, cellular });
    await send({ type: "cellular", wifi: null, ipAddresses: [] });
    expect((await row()).network).toMatchObject({ type: "cellular", cellular: null });
  });

  it("celular não lê o SSW; trocar o tipo liga e desliga a leitura", async () => {
    const { dev } = await enroll("phone", "KIND3");
    const checkin = async () => (await t.api("POST", "/v1/device/checkin", { appVersion: "0.5.0" }, dev.token)).json;
    expect((await checkin()).opsReader).toBe(false);
    expect((await t.api("GET", `/v1/admin/devices/${dev.deviceId}`)).json).toMatchObject({ kind: "phone", opsReader: false });

    expect((await t.api("PATCH", `/v1/admin/devices/${dev.deviceId}`, { kind: "collector" })).status).toBe(200);
    expect((await checkin()).opsReader).toBe(true);
    const audit = await t.db.query("SELECT details FROM auth_events WHERE event = 'device_kind_changed' ORDER BY id DESC LIMIT 1");
    expect(audit.rows[0].details).toMatchObject({ deviceId: dev.deviceId, from: "phone", to: "collector" });
    expect((await t.api("PATCH", `/v1/admin/devices/${dev.deviceId}`, { kind: "tablet" })).status).toBe(400);
  });

  it("responsável: atribuir, trocar e tirar (com data e registro)", async () => {
    const { dev } = await enroll("phone", "KIND4");
    const get = async () => (await t.api("GET", `/v1/admin/devices/${dev.deviceId}`)).json;
    expect((await t.api("PATCH", `/v1/admin/devices/${dev.deviceId}`, { assignee: "  Maria Souza  " })).status).toBe(200);
    const a = await get();
    expect(a.assignee).toBe("Maria Souza");
    expect(a.assignedAt).not.toBeNull();
    // renomear não mexe no responsável
    await t.api("PATCH", `/v1/admin/devices/${dev.deviceId}`, { name: "Celular 01" });
    expect((await get()).assignee).toBe("Maria Souza");
    await t.api("PATCH", `/v1/admin/devices/${dev.deviceId}`, { assignee: "" });
    expect(await get()).toMatchObject({ assignee: null, assignedAt: null });
    const n = await t.db.query("SELECT count(*)::int AS n FROM auth_events WHERE event = 'device_assigned' AND details->>'deviceId' = $1", [dev.deviceId]);
    expect(n.rows[0].n).toBe(2);
    expect((await t.api("PATCH", `/v1/admin/devices/${dev.deviceId}`, { assignee: "x".repeat(81) })).status).toBe(400);
  });
});
