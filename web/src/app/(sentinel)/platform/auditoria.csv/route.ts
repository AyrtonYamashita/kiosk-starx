import { api, type AuthEvent, type Me, type PlatformTenant } from "@/lib/api";
import { CATS, platformAudit } from "../audit";

/** "Exportar CSV" da auditoria da plataforma (Excel em português: ";" e BOM), na categoria escolhida, até 10.000 eventos. */
export async function GET(req: Request) {
  const me = await api<Me>("/v1/admin/me");
  if (!me.platform) return new Response("Não encontrado", { status: 404 });
  const raw = new URL(req.url).searchParams.get("cat") ?? "";
  const cat = raw in CATS && raw !== "all" ? raw : null;
  const { tenants } = await api<{ tenants: PlatformTenant[] }>("/v1/platform/tenants");
  const events: AuthEvent[] = [];
  for (let page = 1; page <= 20; page++) {
    const r = await api<{ events: AuthEvent[]; total?: number }>(`/v1/platform/events?page=${page}&size=500${cat ? `&cat=${cat}` : ""}`);
    events.push(...r.events);
    if (r.events.length < 500) break;
  }
  const rows = platformAudit(events, new Map(tenants.map((t) => [t.id, t.name])));
  const cell = (v: string) => (/[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = [["Quando", "Quem", "O que aconteceu", "Empresa", "Origem", "Resultado"], ...rows.map((r) => [r.when, r.who, r.what, r.tenant, r.ip, r.ok ? "Sucesso" : "Falha"])];
  const day = new Date().toISOString().slice(0, 10);
  return new Response("\ufeff" + lines.map((l) => l.map(cell).join(";")).join("\r\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="auditoria-plataforma${cat ? "-" + cat : ""}-${day}.csv"`,
      "cache-control": "no-store",
    },
  });
}
