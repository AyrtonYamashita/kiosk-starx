import { api, type OpsScanErrors } from "@/lib/api";
import { ErrorsView } from "./ErrorsView";
import { FILTER_KEYS, PAGE_SIZE, type ErrorsFilters } from "./filters";

export const dynamic = "force-dynamic";
export const metadata = { title: "Erros de bipagem · Sentinel MDM" };

/**
 * Erros de bipagem (Proto-Erros): erros por tipo com gravidade (clique filtra o histórico) e o histórico com a
 * mensagem exata do SSW, o código, o colaborador, a carga e o coletor. Sem período, a API olha os últimos 7 dias.
 */
/** hora do servidor do painel: decide "hoje" e os períodos rápidos do mesmo jeito no servidor e no navegador */
const serverNow = () => Date.now();

export default async function ScanErrorsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const filters: ErrorsFilters = {};
  for (const k of FILTER_KEYS) if (sp[k]) filters[k] = sp[k];
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const q = new URLSearchParams(filters as Record<string, string>);
  q.set("page", String(page));
  q.set("size", String(PAGE_SIZE));
  const data = await api<OpsScanErrors>(`/v1/admin/ops/scan-errors?${q}`);
  return <ErrorsView data={data} filters={filters} page={page} serverTime={serverNow()} />;
}
