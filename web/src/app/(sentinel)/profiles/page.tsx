import { api, type Profile } from "@/lib/api";
import { ProfileList } from "./ProfileList";

export const dynamic = "force-dynamic";
export const metadata = { title: "Perfis · Sentinel MDM" };

/** Perfis (Proto-Perfis): a configuração do kiosk (modo, apps, site, PIN, restrições) aplicada a vários aparelhos. */
export default async function ProfilesPage() {
  const { profiles } = await api<{ profiles: Profile[] }>("/v1/admin/profiles");
  // mais usados primeiro
  const sorted = [...profiles].sort((a, b) => (b.devices ?? 0) - (a.devices ?? 0) || a.name.localeCompare(b.name, "pt-BR"));
  return <ProfileList profiles={sorted} />;
}
