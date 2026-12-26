import { notFound } from "next/navigation";
import { api, ApiError, type CatalogApp, type Profile, type RepoApp } from "@/lib/api";
import { ProfileView } from "../ProfileView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Perfil · Sentinel MDM" };

export default async function ProfilePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ salvo?: string }> }) {
  const { id } = await params;
  const { salvo } = await searchParams;
  let profile: Profile, catalog: CatalogApp[], repo: RepoApp[];
  try {
    // em paralelo: cada ida à API custa uma viagem até a VPS
    const [p, c, r] = await Promise.all([
      api<Profile>(`/v1/admin/profiles/${id}`),
      api<{ apps: CatalogApp[] }>("/v1/admin/apps-catalog"),
      api<{ apps: RepoApp[] }>("/v1/admin/apps"),
    ]);
    profile = p;
    catalog = c.apps;
    repo = r.apps;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  // salvar troca o updatedAt: o editor recomeça do que ficou gravado
  return <ProfileView key={profile.updatedAt} profile={profile} catalog={catalog} repo={repo} justCreated={!!salvo} />;
}
