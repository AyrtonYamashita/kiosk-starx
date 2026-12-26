import { api, type OpsHistory } from "@/lib/api";
import { CargasView } from "./CargasView";
import { FILTER_KEYS, type CargasFilters } from "./filters";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cargas · Sentinel MDM" };



/** Cargas (Proto-Cargas): histórico de todas as cargas, mais recentes primeiro, 50 por página (cursor "before"). */
export default async function CargasPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const filters: CargasFilters = {};
  for (const k of FILTER_KEYS) if (sp[k]) filters[k] = sp[k];
  const q = new URLSearchParams(filters as Record<string, string>);
  if (sp.before) q.set("before", sp.before);
  const data = await api<OpsHistory>(`/v1/admin/ops/operations?${q}`);
  return <CargasView data={data} filters={filters} before={sp.before ?? null} />;
}
