import Link from "@/components/Link";
import { AutoRefresh } from "@/components/AutoRefresh";
import { PageHeader } from "@/components/PageHeader";
import { api, type DeviceSummary, type KioskRelease, type Profile, type RepoApp } from "@/lib/api";
import { DevicesTable } from "./DevicesTable";
import { KIND_PARAM, kindFromParam } from "@/lib/deviceKind";

export const dynamic = "force-dynamic";

/** Aparelhos: abas Coletores (coletores de carga, leem o SSW) e Celulares (celulares dos funcionários), ?tipo=. */
export default async function DevicesPage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const kind = kindFromParam((await searchParams).tipo);
  const [{ devices: allDevices }, { profiles }, { apps: repo }, kiosk] = await Promise.all([
    api<{ devices: DeviceSummary[]; onlineWindowSec: number }>("/v1/admin/devices"),
    api<{ profiles: Profile[] }>("/v1/admin/profiles"),
    api<{ apps: RepoApp[] }>("/v1/admin/apps"),
    // versão atual do app do kiosk: só para marcar em âmbar quem está atrás (sem ela, nada fica âmbar)
    api<KioskRelease>("/v1/admin/kiosk-release").catch(() => null),
  ]);
  const devices = allDevices.filter((d) => d.kind === kind);
  const count = { collector: allDevices.filter((d) => d.kind === "collector").length, phone: allDevices.filter((d) => d.kind === "phone").length };
  const tabs = (
    <nav className="dev-kind-tabs" aria-label="Tipo de aparelho">
      {(["collector", "phone"] as const).map((k) => (
        <Link key={k} href={k === "collector" ? "/" : `/?tipo=${KIND_PARAM[k]}`} className="dev-kind-tab" aria-current={k === kind ? "page" : undefined}>
          {k === "collector" ? "Coletores" : "Celulares"} <span className="dev-kind-n">{count[k]}</span>
        </Link>
      ))}
    </nav>
  );
  const current = kiosk?.release
    ? {
        versionName: kiosk.release.versionName,
        versionCode: kiosk.release.versionCode,
        codes: Object.fromEntries(kiosk.devices.filter((v) => v.versionName && v.versionCode != null).map((v) => [v.versionName!, v.versionCode!])),
      }
    : null;
  return (
    <div className="stack wide fit-page devices-page">
      <AutoRefresh seconds={15} />
      {allDevices.length === 0 ? (
        <>
          <PageHeader
            title="Aparelhos"
            actions={
              <Link href="/enroll" className="button primary">
                Cadastrar aparelho
              </Link>
            }
          />
          <div className="card">
            Nenhum aparelho cadastrado ainda. Gere um código em <Link href="/enroll">Cadastro</Link> e use o QR (aparelho novo) ou o código (aparelho que já
            tem o app).
          </div>
        </>
      ) : (
        <DevicesTable
          key={kind}
          kind={kind}
          tabs={tabs}
          devices={devices}
          profiles={profiles.map((p) => ({ id: p.id, name: p.name }))}
          repo={repo.map((a) => ({ packageName: a.packageName, label: a.label }))}
          current={current}
        />
      )}
    </div>
  );
}
