import Link from "next/link";
import { api, type Enrollment, type Me, type Profile, type Release } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { CopyButton } from "@/components/CopyButton";
import { EnrollStatus } from "@/components/EnrollStatus";
import { CreateEnrollment } from "./CreateEnrollment";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function EnrollPage() {
  const [{ enrollments, release }, { profiles }, me] = await Promise.all([
    api<{ enrollments: Enrollment[]; release: Release | null }>("/v1/admin/enrollments"),
    api<{ profiles: Profile[] }>("/v1/admin/profiles"),
    api<Me>("/v1/admin/me"),
  ]);
  const plan = me.plan;
  const full = !!plan && plan.deviceLimit !== null && plan.devicesUsed >= plan.deviceLimit;
  return (
    <div className="stack">
      <PageHeader title="Cadastro de aparelhos" />
      <div className="card small">
        Um <strong>código de cadastro</strong> liga aparelhos ao painel. Ele serve de três formas:
        <ul style={{ margin: "8px 0 0", paddingLeft: 20 }}>
          <li>
            <strong>QR de provisionamento</strong> (aparelho novo ou resetado): instala o app, define o Device Owner e cadastra.
          </li>
          <li>
            <strong>Digitado no aparelho</strong> que já tem o app: administração → Avançado → Painel.
          </li>
          <li>
            <strong>ADB</strong>: comando na página do código.
          </li>
        </ul>
        {!release && <div className="alert warn" style={{ marginTop: 10 }}>Nenhum APK publicado no servidor: o QR fica indisponível até publicar (deploy/README.md).</div>}
        {release && (
          <div className="muted" style={{ marginTop: 10 }}>
            APK publicado: {release.versionName} ({release.versionCode}), {dateTime(release.builtAt)}.
          </div>
        )}
        {plan && plan.deviceLimit !== null && (
          // vagas do plano: no limite, o cadastro de um coletor novo é recusado (recadastrar um que já está aqui vale)
          <div className={`alert ${full ? "warn" : "ok"}`} style={{ marginTop: 10 }}>
            <span>
              Plano: <strong>{plan.devicesUsed}</strong> de <strong>{plan.deviceLimit}</strong> coletores em uso.
              {full && " Limite atingido: coletores novos não entram. Remova um coletor em Aparelhos ou fale com a PStarX para aumentar o plano."}
            </span>
          </div>
        )}
      </div>

      <section className="card stack">
        <h2>Novo código</h2>
        <CreateEnrollment profiles={profiles.map((p) => ({ id: p.id, name: p.name }))} />
      </section>

      <section className="card table-wrap" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th>Nome</th>
              <th>Código</th>
              <th>Usos</th>
              <th className="hide-sm">Validade</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {enrollments.length === 0 && (
              <tr>
                <td colSpan={5} className="muted">
                  Nenhum código ainda.
                </td>
              </tr>
            )}
            {enrollments.map((e) => (
              <tr key={e.id}>
                <td>
                  <Link href={`/enroll/${e.id}`}>
                    <strong>{e.name}</strong>
                  </Link>
                  {e.profileName ? <div className="muted small">perfil {e.profileName}</div> : null}
                  {e.initialConfig ? <div className="muted small">com configuração inicial no QR</div> : null}
                </td>
                <td>
                  <span className="code-cell">
                    <span className="mono">{e.code}</span>
                    <CopyButton text={e.code} label="Copiar código" />
                  </span>
                </td>
                <td>
                  <span className="mono">
                    {e.uses}
                    {e.maxUses !== null ? ` / ${e.maxUses}` : ""}
                  </span>
                  {e.maxUses !== null && e.maxUses > 0 && (
                    <div className="uses-bar" aria-hidden>
                      <span style={{ width: `${Math.min(100, (e.uses / e.maxUses) * 100)}%` }} />
                    </div>
                  )}
                </td>
                <td className="hide-sm">{e.expiresAt ? dateTime(e.expiresAt) : "sem validade"}</td>
                <td>
                  <EnrollStatus status={e.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
