import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { Pager } from "@/components/Pager";
import { api, type AuthEvent, type Me, type PlatformTenant } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { TenantCard, TenantRow } from "./TenantForms";
import { PageHeader } from "@/components/PageHeader";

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

/** Eventos por página na auditoria da plataforma. */
const PAGE_SIZE = 10;

/** Painel da plataforma (PStarX): empresas, plano, suspensão, "entrar como" e a auditoria paginada (?pagina=). */
export default async function PlatformPage({ searchParams }: { searchParams: Promise<{ pagina?: string; criada?: string }> }) {
  const me = await api<Me>("/v1/admin/me");
  if (!me.platform) notFound();
  const s = await searchParams;
  const pageNo = Math.max(1, Math.floor(Number(s.pagina)) || 1);
  const [{ tenants }, audit] = await Promise.all([
    api<{ tenants: PlatformTenant[] }>("/v1/platform/tenants"),
    api<{ events: AuthEvent[]; total?: number }>(`/v1/platform/events?page=${pageNo}&size=${PAGE_SIZE}`),
  ]);
  const { events } = audit;
  // API anterior (sem total): uma página só, com o que veio
  const total = typeof audit.total === "number" ? audit.total : events.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (n: number) => (n > 1 ? `/platform?pagina=${n}#auditoria` : "/platform#auditoria");
  const names = new Map(tenants.map((t) => [t.id, t.name]));
  return (
    <div className="stack wide">
      <PageHeader
        title="Empresas"
        actions={
          <Link href="/platform/new" className="button primary">
            Nova empresa
          </Link>
        }
      />
      <div className="page-header">
        <p>
          Cada empresa vê só os coletores, usuários e cargas dela. Para dar suporte, entre na empresa: a sessão passa a ver o que um administrador dela vê, e a
          entrada fica na auditoria da empresa.
        </p>
      </div>

      {s.criada && (
        // volta da criação (Nova empresa)
        <div className="alert ok">
          <span>
            Empresa <strong>{s.criada.slice(0, 80)}</strong> criada. Passe a senha inicial do administrador por um canal seguro; ele troca em Conta.
          </span>
        </div>
      )}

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

      <section id="auditoria" className="card stack" style={{ padding: 0, gap: 0 }}>
        <h2 style={{ margin: 0, padding: "12px 16px", borderBottom: "1px solid var(--rule)" }}>Auditoria da plataforma</h2>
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
        <div className="list-foot">
          <span className="muted small">
            {total === 0
              ? "nenhum evento"
              : `${(pageNo - 1) * PAGE_SIZE + 1}–${(pageNo - 1) * PAGE_SIZE + events.length} de ${total} ${total === 1 ? "evento" : "eventos"}`}
          </span>
          <span className="spacer" />
          <Pager page={pageNo} pages={pages} href={href} />
        </div>
      </section>
    </div>
  );
}
