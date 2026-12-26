import { api, type KioskRelease, type Me, type Releases, type RepoApp } from "@/lib/api";
import { AppsView } from "./AppsView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Apps · Sentinel MDM" };

/**
 * Apps (Proto-Apps e Proto-Tenant-Apps). Na empresa: o app do kiosk (versão atual e histórico) e o repositório de
 * apps dos aparelhos. Na plataforma (sem empresa): subir o APK do kiosk, o histórico dele e o do leitor do SSW.
 */
export default async function AppsPage() {
  const me = await api<Me>("/v1/admin/me");
  const [releases, kiosk, repo] = await Promise.all([
    api<Releases>("/v1/admin/releases"),
    api<KioskRelease>("/v1/admin/kiosk-release"),
    me.tenant ? api<{ apps: RepoApp[]; maxApkMb: number }>("/v1/admin/apps") : Promise.resolve(null),
  ]);
  return (
    <AppsView
      platform={!me.tenant}
      canPublish={me.platform}
      releases={releases}
      autoUpdate={kiosk.autoUpdate}
      kioskMaxMb={kiosk.maxApkMb}
      repo={repo?.apps ?? null}
      repoMaxMb={repo?.maxApkMb ?? kiosk.maxApkMb}
    />
  );
}
