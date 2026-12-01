import Link from "next/link";
import { AutoRefresh } from "@/components/AutoRefresh";
import { api, type DeviceSummary, type Profile, type RepoApp } from "@/lib/api";
import { DevicesTable } from "./DevicesTable";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function DevicesPage() {
  const [{ devices }, { profiles }, { apps: repo }] = await Promise.all([
    api<{ devices: DeviceSummary[]; onlineWindowSec: number }>("/v1/admin/devices"),
    api<{ profiles: Profile[] }>("/v1/admin/profiles"),
    api<{ apps: RepoApp[] }>("/v1/admin/apps"),
  ]);
  return (
    <div className="stack wide fit-page">
      <AutoRefresh seconds={15} />
      <PageHeader
        title="Aparelhos"
        actions={
          <Link href="/enroll" className="button primary">
            Cadastrar aparelho
          </Link>
        }
      />

      {devices.length === 0 ? (
        <div className="card">
          Nenhum aparelho cadastrado ainda. Gere um código em <Link href="/enroll">Cadastro</Link> e use o QR (aparelho novo) ou o
          código (aparelho que já tem o app).
        </div>
      ) : (
        <DevicesTable devices={devices} profiles={profiles.map((p) => ({ id: p.id, name: p.name }))} repo={repo.map((a) => ({ packageName: a.packageName, label: a.label }))} />
      )}
    </div>
  );
}
