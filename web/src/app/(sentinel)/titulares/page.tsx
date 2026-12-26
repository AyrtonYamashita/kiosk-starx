import { notFound } from "next/navigation";
import { api, type Me } from "@/lib/api";
import { PrivacyView, type Subject } from "./PrivacyView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Privacidade · Sentinel MDM" };

/**
 * Privacidade (Proto-Privacidade): direitos dos titulares (LGPD, art. 18). Os colaboradores não acessam o painel, então
 * o administrador atende por eles: confirma o que existe, exporta a cópia e anonimiza. Só administradores.
 */
export default async function PrivacyPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await api<Me>("/v1/admin/me");
  if (me.role !== "admin") notFound();
  const { q = "" } = await searchParams;
  const query = q.trim().slice(0, 64);
  const { subjects } = await api<{ subjects: Subject[] }>(`/v1/admin/privacy/subjects?q=${encodeURIComponent(query)}`);
  return <PrivacyView q={query} subjects={subjects} />;
}
