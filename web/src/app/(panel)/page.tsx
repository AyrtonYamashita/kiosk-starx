import Link from "@/components/Link";
import { AutoRefresh } from "@/components/AutoRefresh";
import { PageHeader } from "@/components/PageHeader";
import { api, type DeviceSummary, type KioskRelease, type Profile, type RepoApp } from "@/lib/api";
import { DevicesTable } from "./DevicesTable";

export const dynamic = "force-dynamic";

export default async function DevicesPage() {
  const [{ devices }, { profiles }, { apps: repo }, kiosk] = await Promise.all([
    api<{ devices: DeviceSummary[]; onlineWindowSec: number }>("/v1/admin/devices"),
    api<{ profiles: Profile[] }>("/v1/admin/profiles"),
    api<{ apps: RepoApp[] }>("/v1/admin/apps"),
    // versão atual do app do kiosk: só para marcar em âmbar quem está atrás (sem ela, nada fica âmbar)
    api<KioskRelease>("/v1/admin/kiosk-release").catch(() => null),
  ]);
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
      {devices.length === 0 ? (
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
          devices={devices}
          profiles={profiles.map((p) => ({ id: p.id, name: p.name }))}
          repo={repo.map((a) => ({ packageName: a.packageName, label: a.label }))}
          current={current}
        />
      )}
    </div>
  );
}
