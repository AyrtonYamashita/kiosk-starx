import { AutoRefresh } from "@/components/AutoRefresh";
import { api, type DeviceSummary, type KioskRelease, type Profile, type RepoApp } from "@/lib/api";
import { kindFromParam } from "@/lib/deviceKind";
import { DevicesView } from "./DevicesView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Aparelhos · Sentinel MDM" };

/** Painel de aparelhos: coletores (leem o SSW) e celulares dos funcionários, ?tipo=. */
export default async function DevicesPage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const kind = kindFromParam((await searchParams).tipo);
  const [{ devices: all }, { profiles }, { apps: repo }, kiosk] = await Promise.all([
    api<{ devices: DeviceSummary[]; onlineWindowSec: number }>("/v1/admin/devices"),
    api<{ profiles: Profile[] }>("/v1/admin/profiles"),
    api<{ apps: RepoApp[] }>("/v1/admin/apps"),
    // versão atual do app do kiosk: só para marcar quem está atrás (sem ela, ninguém aparece desatualizado)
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
    <>
      <AutoRefresh seconds={15} />
      <DevicesView
        key={kind}
        kind={kind}
        devices={all.filter((d) => d.kind === kind)}
        counts={{ collector: all.filter((d) => d.kind === "collector").length, phone: all.filter((d) => d.kind === "phone").length }}
        profiles={profiles.map((p) => ({ id: p.id, name: p.name }))}
        repo={repo.map((a) => ({ packageName: a.packageName, label: a.label }))}
        current={current}
      />
    </>
  );
}
