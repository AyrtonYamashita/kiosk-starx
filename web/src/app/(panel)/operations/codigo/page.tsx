import Link from "next/link";
import { ArrowRight, CircleCheck, CircleX, Search } from "lucide-react";
import { TriangleAlert } from "@/components/animate-ui/icons/triangle-alert";
import { ApiError, api, type OpsCodeHit } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { CODE_KIND, END_LABEL, fmtClock, fmtQty } from "@/lib/opsFormat";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

type Op = NonNullable<OpsCodeHit["operation"]>;

/**
 * Consultar carga (canvas "Consulta-carga"): um campo só; o resultado mostra em que carga(s) o código apareceu
 * (colaborador, coletor, início e "Abrir carga") e cada bipagem dele. A busca é pelo código do volume (inteiro ou o
 * começo); o painel não guarda o CTRC de cada volume, então a busca por CTRC ainda não existe.
 */
export default async function CodeSearchPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const code = ((await searchParams).code ?? "").trim();
  let results: OpsCodeHit[] | null = null;
  let error: string | null = null;
  if (code) {
    try {
      results = (await api<{ results: OpsCodeHit[] }>(`/v1/admin/ops/scans?code=${encodeURIComponent(code)}`)).results;
    } catch (e) {
      error = e instanceof ApiError ? e.message : "Não foi possível consultar agora.";
    }
  }
  // cargas em que o código apareceu, na ordem do resultado (mais recentes primeiro)
  const ops = new Map<string, { op: Op; device: OpsCodeHit["device"]; hits: OpsCodeHit[] }>();
  for (const r of results ?? []) {
    if (!r.operation) continue;
    const g = ops.get(r.operation.id) ?? { op: r.operation, device: r.device, hits: [] };
    g.hits.push(r);
    ops.set(r.operation.id, g);
  }
  const groups = [...ops.values()];

  return (
    <div className="consulta">
      <PageHeader title="Consultar carga" sub="Digite o código do volume (inteiro ou o começo). A busca é feita no histórico de cargas." />

      <form method="get" className="consulta-form" role="search">
        <label className="dev-search consulta-input">
          <Search size={18} strokeWidth={1.75} aria-hidden />
          <input name="code" defaultValue={code} minLength={3} maxLength={80} required autoFocus className="mono" inputMode="numeric" aria-label="Código do volume" placeholder="Código do volume" />
        </label>
        <button className="primary">Consultar</button>
      </form>

      {error && <div className="alert error">{error}</div>}

      {results && results.length === 0 && (
        <div className="card consulta-empty">
          <TriangleAlert size={22} strokeWidth={1.75} />
          <strong>Nada encontrado para este código</strong>
          <span className="muted small">Códigos lidos nos coletores com app 0.5.2 ou mais novo, guardados por 1 ano.</span>
        </div>
      )}

      {groups.map((g, gi) => {
        const open = !g.op.endedAt;
        return (
          <section key={g.op.id} className="card consulta-card">
            {gi === 0 && (
              <span className="section-label">
                Encontrado em {groups.length} {groups.length === 1 ? "carga" : "cargas"}
              </span>
            )}
            <div className="consulta-head">
              <span className="consulta-title">
                <strong>{g.op.fnLabel}</strong>
                <span className="mono small muted">{g.op.plate}</span>
              </span>
              {open ? (
                <span className="badge blue">
                  <span className="dot" /> Em andamento
                </span>
              ) : (
                <span className={`badge ${g.op.endReason === "concluded" ? "ok" : "off"}`}>
                  <span className="dot" /> {END_LABEL[g.op.endReason ?? ""] ?? "Encerrada"}
                </span>
              )}
            </div>
            <dl className="consulta-kv">
              <dt>Colaborador</dt>
              <dd>{g.op.user ?? "—"}</dd>
              <dt>Coletor</dt>
              <dd>
                <Link href={`/devices/${g.device.id}`} className="mono">
                  {g.device.name}
                </Link>
              </dd>
              <dt>Início</dt>
              <dd>{dateTime(g.op.startedAt)}</dd>
            </dl>
            <ul className="consulta-hits">
              {g.hits.map((r, i) => {
                const [, label] = CODE_KIND[r.kind] ?? ["off", r.kind];
                return (
                  <li key={`${r.at}-${i}`}>
                    {r.kind === "lido" ? (
                      <CircleCheck size={20} strokeWidth={1.75} className="state-ico good" aria-hidden />
                    ) : r.kind === "erro" ? (
                      <CircleX size={20} strokeWidth={1.75} className="state-ico bad" aria-hidden />
                    ) : (
                      <TriangleAlert size={20} strokeWidth={1.75} className="state-ico warn" />
                    )}
                    <span className="consulta-hit-main">
                      <span className="mono">{r.code}</span>
                      <span className="muted small">
                        {label}
                        {r.error ? ` · ${r.error}` : ""}
                        {r.shotId && (
                          <a href={`/scan-shots/${r.shotId}`} target="_blank" rel="noopener" className="shot-link">
                            ver print
                          </a>
                        )}
                      </span>
                    </span>
                    <span className="consulta-hit-side mono small">
                      <span>{fmtClock(r.at)}</span>
                      <span className="muted">{r.readQty === null ? "—" : `posição ${fmtQty(r.readQty)}`}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <Link href={`/operations/${g.device.id}?op=${g.op.id}`} className="button consulta-open">
              Abrir carga <ArrowRight size={18} strokeWidth={2} aria-hidden />
            </Link>
          </section>
        );
      })}
    </div>
  );
}
