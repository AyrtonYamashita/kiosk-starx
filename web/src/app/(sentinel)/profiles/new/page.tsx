import { api, type CatalogApp, type RepoApp } from "@/lib/api";
import { ProfileView } from "../ProfileView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Novo perfil · Sentinel MDM" };

export default async function NewProfilePage() {
  const [{ apps }, { apps: repo }] = await Promise.all([
    api<{ apps: CatalogApp[] }>("/v1/admin/apps-catalog"),
    api<{ apps: RepoApp[] }>("/v1/admin/apps"),
  ]);
  return <ProfileView profile={null} catalog={apps} repo={repo} />;
}
