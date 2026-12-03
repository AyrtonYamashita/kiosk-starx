import Link from "@/components/Link";
import { ChevronRight, Globe, LayoutGrid, Plus, Power, Smartphone } from "lucide-react";
import { api, type Profile } from "@/lib/api";
import { TZ } from "@/lib/format";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });

/** Modo do kiosk com ícone (canvas "Perfis-lista"). */
function Mode({ p }: { p: Profile }) {
  const k = p.config?.kiosk ?? {};
  if (k.enabled === false)
    return (
      <span className="profile-mode off">
        <Power size={18} strokeWidth={1.75} aria-hidden /> Kiosk desligado
      </span>
    );
  if (k.mode === "web")
    return (
      <span className="profile-mode" title={k.web?.url || undefined}>
        <Globe size={18} strokeWidth={1.75} aria-hidden /> Site
      </span>
    );
  if (k.mode === "app")
    return (
      <span className="profile-mode" title={k.app ?? undefined}>
        <Smartphone size={18} strokeWidth={1.75} aria-hidden /> App único
      </span>
    );
  return (
    <span className="profile-mode" title={`${(k.apps ?? []).length} app(s) na grade`}>
      <LayoutGrid size={18} strokeWidth={1.75} aria-hidden /> Grade de apps
    </span>
  );
}

/** dd/mm/aa (cards do celular) */
const day2 = (iso: string | null | undefined) => (iso ? day(iso).replace(/\/\d{2}(\d{2})$/, "/$1") : "—");

/** Perfis: a configuração do kiosk (modo, apps, site, PIN, restrições) aplicada a vários aparelhos. */
export default async function ProfilesPage() {
  const { profiles } = await api<{ profiles: Profile[] }>("/v1/admin/profiles");
  const devices = profiles.reduce((n, p) => n + (p.devices ?? 0), 0);
  return (
    <div className="stack">
      <PageHeader
        title="Perfis"
        mobileInline
        aside={<span>Configurações que os aparelhos recebem</span>}
        actions={
          <Link href="/profiles/new" className="button primary">
            <Plus size={18} strokeWidth={2} aria-hidden /> Novo perfil
          </Link>
        }
      />
      {profiles.length === 0 ? (
        <div className="card muted">
          Nenhum perfil ainda. Um perfil é a configuração do kiosk aplicada a vários aparelhos; ao salvar, os aparelhos dele recebem no próximo contato.
        </div>
      ) : (
        <div className="card list-card">
          <div className="table-wrap">
            <table className="gt" style={{ "--cols": "minmax(0,1.4fr) 200px 150px 130px 170px 44px", "--gap": "16px", "--row": "69px" } as React.CSSProperties}>
              <thead>
                <tr>
                  <th>Perfil</th>
                  <th>Modo de configuração</th>
                  <th className="r">Aparelhos</th>
                  <th>Criado em</th>
                  <th>Última atualização</th>
                  <th>
                    <span className="sr-only">Abrir</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {/* mais usados primeiro, como no canvas "Perfis-lista" */}
                {[...profiles].sort((a, b) => (b.devices ?? 0) - (a.devices ?? 0) || a.name.localeCompare(b.name, "pt-BR")).map((p) => (
                  <tr key={p.id} className="row-link">
                    <td className="strong">
                      <Link href={`/profiles/${p.id}`} className="row-link-a">
                        {p.name}
                      </Link>
                    </td>
                    <td>
                      <Mode p={p} />
                    </td>
                    <td className="r num">{p.devices ?? 0}</td>
                    <td className="num soft">{day(p.createdAt)}</td>
                    <td className="num soft">{day(p.updatedAt)}</td>
                    <td className="end">
                      <ChevronRight size={18} strokeWidth={1.75} aria-hidden className="quick-chev" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="m-cards" aria-label="Perfis">
            {[...profiles].sort((a, b) => (b.devices ?? 0) - (a.devices ?? 0) || a.name.localeCompare(b.name, "pt-BR")).map((p) => (
              <li key={p.id}>
                <Link href={`/profiles/${p.id}`} className="m-card" aria-label={`Abrir perfil ${p.name}`}>
                  <span className="m-card-head">
                    <span className="m-card-title">{p.name}</span>
                    <ChevronRight size={18} strokeWidth={1.75} aria-hidden className="quick-chev" />
                  </span>
                  <Mode p={p} />
                  <span className="m-card-stats" style={{ gridTemplateColumns: "0.8fr 1fr 1fr" }}>
                    <span>
                      <span className="m-stat-label">Aparelhos</span>
                      <span className="m-stat-value">{p.devices ?? 0}</span>
                    </span>
                    <span>
                      <span className="m-stat-label">Criado</span>
                      <span className="m-stat-value">{day2(p.createdAt)}</span>
                    </span>
                    <span>
                      <span className="m-stat-label">Atualizado</span>
                      <span className="m-stat-value">{day2(p.updatedAt)}</span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="gt-foot">
            {profiles.length} {profiles.length === 1 ? "perfil" : "perfis"} · {devices} {devices === 1 ? "aparelho" : "aparelhos"}
          </div>
        </div>
      )}
    </div>
  );
}
