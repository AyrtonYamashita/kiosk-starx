import { notFound } from "next/navigation";
import { api, type AuthEvent, type Me, type PlatformTenant } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { CreateTenantForm, TenantCard, TenantRow } from "./TenantForms";

export const dynamic = "force-dynamic";

const EVENT_LABEL: Record<string, string> = {
  tenant_created: "empresa criada",
  tenant_updated: "empresa alterada",
  tenant_suspended: "empresa suspensa",
  tenant_reactivated: "empresa reativada",
  tenant_plan_changed: "plano alterado",
  tenant_enter: "entrou na empresa",
  tenant_exit: "saiu da empresa",
  login_success: "login",
  login_failure: "falha de login",
  login_blocked: "barrado (bloqueio)",
  lockout: "bloqueio",
  logout: "saiu",
};

/** Painel da plataforma (PStarX): empresas, primeiro administrador, suspensão e "entrar como". */
export default async function PlatformPage() {
  const me = await api<Me>("/v1/admin/me");
  if (!me.platform) notFound();
  const [{ tenants }, { events }] = await Promise.all([
    api<{ tenants: PlatformTenant[] }>("/v1/platform/tenants"),
    api<{ events: AuthEvent[] }>("/v1/platform/events?limit=50"),
  ]);
  const names = new Map(tenants.map((t) => [t.id, t.name]));
  return (
    <div className="stack wide">
      <div className="page-header">
        <h1>Empresas</h1>
        <p>
          Cada empresa vê só os coletores, usuários e cargas dela. Para dar suporte, entre na empresa: a sessão passa a ver o que um administrador dela vê, e a
          entrada fica na auditoria da empresa.
        </p>
      </div>

      <section className="card stack" style={{ padding: 0, gap: 0 }}>
        <h2 style={{ margin: 0, padding: "12px 16px", borderBottom: "1px solid var(--rule)" }}>Empresas ({tenants.length})</h2>
        {/* computador: tabela; celular (até 640 px): um card por empresa, sem rolagem lateral */}
        <div className="table-wrap tenant-table">
          <table>
            <thead>
              <tr>
                <th>Empresa</th>
                <th>Situação</th>
                <th>Coletores</th>
                <th>Plano</th>
                <th>Usuários</th>
                <th>Último contato</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {tenants.map((t) => (
                <TenantRow key={t.id} tenant={t} current={me.tenant?.id === t.id} />
              ))}
            </tbody>
          </table>
        </div>
        <div className="tenant-cards">
          {tenants.map((t) => (
            <TenantCard key={t.id} tenant={t} current={me.tenant?.id === t.id} />
          ))}
        </div>
      </section>

      <section className="card stack">
        <h2>Nova empresa</h2>
        <CreateTenantForm />
      </section>

      <section className="card stack" style={{ padding: 0, gap: 0 }}>
        <h2 style={{ margin: 0, padding: "12px 16px", borderBottom: "1px solid var(--rule)" }}>Auditoria da plataforma (últimos 50)</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Quando</th>
                <th>Evento</th>
                <th>Conta</th>
                <th className="hide-sm">Detalhe</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => {
                const tid = typeof e.details?.tenantId === "string" ? e.details.tenantId : null;
                return (
                  <tr key={e.id}>
                    <td className="small mono">{dateTime(e.createdAt)}</td>
                    <td>{EVENT_LABEL[e.event] ?? e.event}</td>
                    <td className="mono small">{e.username ?? e.identifier ?? "—"}</td>
                    <td className="hide-sm small muted">{tid ? (names.get(tid) ?? tid) : e.ip ?? ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
