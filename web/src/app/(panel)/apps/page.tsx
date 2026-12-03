import Link from "@/components/Link";
import { ArrowLeft, Upload } from "lucide-react";
import { api, type KioskRelease as KR, type Me, type Releases, type RepoApp } from "@/lib/api";
import { bytes, dateTime } from "@/lib/format";
import { DeleteApp, DeleteVersion, RenameApp } from "./AppForms";
import { KioskVersions, PilotDevices, ReaderVersions } from "./Releases";
import { UploadApk } from "./UploadApk";
import { PageHeader } from "@/components/PageHeader";
import { KioskOverview } from "./KioskOverview";

export const dynamic = "force-dynamic";

export default async function AppsPage({ searchParams }: { searchParams: Promise<{ vp?: string; enviar?: string }> }) {
  const sp = await searchParams;
  const vp = Number(sp.vp) || 1;
  // celular: "Enviar apk" abre a tela de envio (canvas "Mobile-apps-app"); no desktop o card fica sempre ao lado
  const sending = sp.enviar === "1";
  const me = await api<Me>("/v1/admin/me");
  // usuário da plataforma: só o app do kiosk (o repositório de apps é de cada empresa)
  if (!me.tenant) {
    const [kiosk, releases] = await Promise.all([api<KR>("/v1/admin/kiosk-release"), api<Releases>("/v1/admin/releases")]);
    return (
      <div className="stack">
        <PageHeader
          title="Versões"
          sub={<>Conta da plataforma: o app do kiosk e o leitor do SSW valem para todas as empresas. Para ver uma empresa, entre nela em <Link href="/platform">Empresas</Link>.</>}
        />

      <div className="card release-how">
        <ol>
          <li>
            <strong>Enviar</strong>
            <span className="muted small">o APK fica no servidor; nenhum coletor recebe</span>
          </li>
          <li>
            <strong>Pilotos</strong>
            <span className="muted small">só os coletores marcados como piloto recebem, em produção</span>
          </li>
          <li>
            <strong>Todos</strong>
            <span className="muted small">todos recebem; o teste acaba</span>
          </li>
        </ol>
        <span className="muted small">
          Cada passo pode ser agora ou agendado. Um coletor com carga aberta só recebe (e só recarrega a página) quando ela fechar.
        </span>
      </div>

      <section className="card stack">
        <h2>App do kiosk (StarX Kiosk)</h2>
        <KioskVersions data={releases} canPublish={me.platform} maxApkMb={kiosk.maxApkMb} autoUpdate={kiosk.autoUpdate} />
      </section>

      <section className="card stack">
        <h2>Leitor do SSW</h2>
        <ReaderVersions data={releases} canPublish={me.platform} />
      </section>

      <section className="card stack">
        <h2>Coletores piloto</h2>
        <PilotDevices data={releases} />
      </section>
      </div>
    );
  }
  const [{ apps, maxApkMb }, kiosk, releases] = await Promise.all([
    api<{ apps: RepoApp[]; maxApkMb: number }>("/v1/admin/apps"),
    api<KR>("/v1/admin/kiosk-release"),
    api<Releases>("/v1/admin/releases"),
  ]);
  return (
    <div className={`stack apps-page${sending ? " sending" : ""}`}>
      <PageHeader
        title="Apps"
        aside={<span>Versões do Kiosk e aplicativos dos coletores</span>}
        mobileInline
        actions={
          <Link href="/apps?enviar=1" className="button primary apps-send-m">
            <Upload size={18} strokeWidth={1.75} aria-hidden /> Enviar apk
          </Link>
        }
      />
      <div className="apps-send-head">
        <Link href="/apps" className="apps-send-back" aria-label="Voltar">
          <ArrowLeft size={20} strokeWidth={1.75} aria-hidden />
        </Link>
        <h1>Enviar apk</h1>
      </div>

      <div className="apps-grid">
        <div className="stack apps-main">
          <KioskOverview data={releases} page={vp} />
        </div>
        <aside className="stack apps-side">
          <section className="card stack upload-card">
            <h2 className="card-title">Enviar aplicativo para o repositório</h2>
            <span className="upload-sub" title="Inclua o app num perfil para os aparelhos dele instalarem e manterem na versão mais nova.">
              Aplicativos que o kiosk pode abrir nos coletores.
            </span>
            <UploadApk maxApkMb={maxApkMb} />
          </section>
        </aside>
      </div>

      <details className="card apps-more">
        <summary>Publicação do Kiosk e do leitor do SSW (pilotos, todos e agendamentos)</summary>
        <div className="stack" style={{ marginTop: 12 }}>
          <span className="muted small">
            Enviar → Pilotos → Todos. Cada passo pode ser agora ou agendado. Um coletor com carga aberta só recebe (e só recarrega a página) quando ela fechar.
          </span>
          <section className="stack">
            <h3>App do kiosk (StarX Kiosk)</h3>
            <KioskVersions data={releases} canPublish={me.platform} maxApkMb={kiosk.maxApkMb} autoUpdate={kiosk.autoUpdate} />
          </section>
          <section className="stack">
            <h3>Leitor do SSW</h3>
            <ReaderVersions data={releases} canPublish={me.platform} />
          </section>
          <section className="stack">
            <h3>Coletores piloto</h3>
            <PilotDevices data={releases} />
          </section>
        </div>
      </details>

      <h2 className="section-title">Repositório de apps da empresa</h2>

      {apps.length === 0 && <div className="card muted">Nenhum app no repositório ainda.</div>}

      {apps.map((a) => (
        <section key={a.packageName} className="card stack">
          <div className="row">
            <h2 style={{ margin: 0 }}>{a.label}</h2>
            <span className="mono small muted">{a.packageName}</span>
          </div>
          <div className="row small">
            <span>
              Instalado em <strong>{a.installedDevices}</strong> aparelho(s), <strong>{a.upToDateDevices}</strong> na versão mais nova.
            </span>
            <span className="muted">
              Perfis:{" "}
              {a.profiles.length
                ? a.profiles.map((p, i) => (
                    <span key={p.id}>
                      {i > 0 && ", "}
                      <Link href={`/profiles/${p.id}`}>{p.name}</Link>
                    </span>
                  ))
                : "nenhum"}
            </span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Versão</th>
                  <th>Tamanho</th>
                  <th className="hide-sm">Android mín.</th>
                  <th className="hide-sm">Enviado</th>
                  <th>Aparelhos</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {a.versions.map((v, i) => (
                  <tr key={v.id}>
                    <td>
                      {v.versionName ?? "—"} <span className="muted">({v.versionCode})</span> {i === 0 && <span className="badge ok">mais nova</span>}
                    </td>
                    <td className="small">{v.sizeBytes < 1_048_576 ? `${Math.max(1, Math.round(v.sizeBytes / 1024))} KB` : bytes(v.sizeBytes)}</td>
                    <td className="hide-sm small">{v.minSdk ? `SDK ${v.minSdk}` : "—"}</td>
                    <td className="hide-sm small">
                      {dateTime(v.uploadedAt)}
                      <div className="muted">{v.uploadedBy ?? ""}</div>
                    </td>
                    <td className="small">{v.devices}</td>
                    <td>
                      <DeleteVersion packageName={a.packageName} versionCode={v.versionCode} label={a.label} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details>
            <summary className="small">Administrar</summary>
            <div className="stack" style={{ marginTop: 8 }}>
              <RenameApp packageName={a.packageName} label={a.label} />
              <span className="muted small mono">assinatura SHA-256 {a.signingCertSha256}</span>
              <DeleteApp packageName={a.packageName} label={a.label} />
            </div>
          </details>
        </section>
      ))}
    </div>
  );
}
