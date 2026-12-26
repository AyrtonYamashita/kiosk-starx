import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import {
  api,
  ApiError,
  type CatalogApp,
  type Command,
  type DeviceDetail,
  type Profile,
  type RepoApp,
  type Screenshot,
} from "@/lib/api";
import { DeviceView } from "./DeviceView";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Aparelho · Sentinel MDM" };

/** Ficha do aparelho: busca tudo em paralelo (cada ida à API é uma viagem até a VPS) e entrega para a tela. */
export default async function DevicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let d: DeviceDetail;
  let profiles: Profile[],
    commands: Command[],
    screenshots: Screenshot[],
    repo: RepoApp[],
    catalog: CatalogApp[];
  try {
    const [detail, p, c, r, cat] = await Promise.all([
      api<DeviceDetail>(`/v1/admin/devices/${id}`),
      api<{ profiles: Profile[] }>("/v1/admin/profiles"),
      api<{ commands: Command[]; screenshots: Screenshot[] }>(
        `/v1/admin/devices/${id}/commands`,
      ),
      api<{ apps: RepoApp[] }>("/v1/admin/apps"),
      api<{ apps: CatalogApp[] }>("/v1/admin/apps-catalog"),
    ]);
    d = detail;
    profiles = p.profiles;
    ({ commands, screenshots } = c);
    repo = r.apps;
    catalog = cat.apps;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  // comando pendente: atualiza a cada 2 s para mostrar o resultado logo
  const pending = commands.some(
    (c) => c.status === "pending" || c.status === "sent",
  );
  return (
    <>
      <AutoRefresh seconds={pending ? 2 : 15} />
      <DeviceView
        device={d}
        profiles={profiles.map((p) => ({
          id: p.id,
          name: p.name,
          config: p.config,
        }))}
        catalog={catalog}
        repo={repo}
        commands={commands}
        screenshots={screenshots}
      />
    </>
  );
}
