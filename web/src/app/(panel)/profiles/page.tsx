import Link from "next/link";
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
        <Power size={16} strokeWidth={1.75} aria-hidden /> Kiosk desligado
      </span>
    );
  if (k.mode === "web")
    return (
      <span className="profile-mode" title={k.web?.url || undefined}>
        <Globe size={16} strokeWidth={1.75} aria-hidden /> Site
      </span>
    );
  if (k.mode === "app")
    return (
      <span className="profile-mode" title={k.app ?? undefined}>
        <Smartphone size={16} strokeWidth={1.75} aria-hidden /> App único
      </span>
    );
  return (
    <span className="profile-mode" title={`${(k.apps ?? []).length} app(s) na grade`}>
      <LayoutGrid size={16} strokeWidth={1.75} aria-hidden /> Grade de apps
    </span>
  );
}

/** Perfis: a configuração do kiosk (modo, apps, site, PIN, restrições) aplicada a vários aparelhos. */
export default async function ProfilesPage() {
  const { profiles } = await api<{ profiles: Profile[] }>("/v1/admin/profiles");
  const devices = profiles.reduce((n, p) => n + (p.devices ?? 0), 0);
  return (
    <div className="stack">
      <PageHeader
        title="Perfis"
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
            <table className="dev-table">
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
                {profiles.map((p) => (
                  <tr key={p.id} className="row-link">
                    <td>
                      <Link href={`/profiles/${p.id}`} className="row-link-a">
                        <strong>{p.name}</strong>
                      </Link>
                    </td>
                    <td>
                      <Mode p={p} />
                    </td>
                    <td className="r mono">{p.devices ?? 0}</td>
                    <td>{day(p.createdAt)}</td>
                    <td>{day(p.updatedAt)}</td>
                    <td style={{ textAlign: "right" }}>
                      <ChevronRight size={18} strokeWidth={1.75} aria-hidden className="quick-chev" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="list-foot muted small">
            {profiles.length} {profiles.length === 1 ? "perfil" : "perfis"} · {devices} {devices === 1 ? "aparelho" : "aparelhos"}
          </div>
        </div>
      )}
    </div>
  );
}
