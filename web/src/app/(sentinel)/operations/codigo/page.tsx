import { ApiError, api, type OpsCodeHit } from "@/lib/api";
import { CodeSearchView } from "./CodeSearchView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Consultar carga · Sentinel MDM" };

/**
 * Consultar carga (Proto-Consultar): um campo só. O resultado mostra em que carga(s) o código apareceu e cada
 * bipagem dele. A busca é pelo código do volume (inteiro ou o começo) ou pelo CTRC, que o painel conhece pelas
 * mensagens de erro do SSW ("Este volume é do CTRC …").
 */
export default async function CodeSearchPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const code = ((await searchParams).code ?? "").trim().slice(0, 80);
  let results: OpsCodeHit[] | null = null;
  let error: string | null = null;
  if (code) {
    try {
      results = (await api<{ results: OpsCodeHit[] }>(`/v1/admin/ops/scans?code=${encodeURIComponent(code)}`)).results;
    } catch (e) {
      error = e instanceof ApiError ? e.message : "Não foi possível consultar agora.";
    }
  }
  return <CodeSearchView key={code} code={code} results={results} error={error} />;
}
