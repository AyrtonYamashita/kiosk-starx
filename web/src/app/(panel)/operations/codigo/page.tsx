import { Fragment } from "react";
import { RecentSearches, RememberSearch } from "./RecentSearches";
import Link from "@/components/Link";
import { ArrowLeft, ArrowRight, CircleCheck, CircleX, Search, X } from "lucide-react";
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
 * começo) ou pelo CTRC, que o painel conhece pelas mensagens de erro do SSW ("Este volume é do CTRC …").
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
      <PageHeader title="Consultar carga" sub="Digite o código do volume (inteiro ou o começo) ou o CTRC que apareceu num erro de bipagem. A busca é feita no histórico de cargas." />
      {/* celular: fechar + título (canvas "Mobile-consulta-*") */}
      <div className="consulta-mhead">
        <Link href={code ? "/operations/codigo" : "/operations"} className="consulta-close" aria-label={code ? "Nova consulta" : "Fechar consulta"}>
          {code ? <ArrowLeft size={20} strokeWidth={1.75} aria-hidden /> : <X size={20} strokeWidth={1.75} aria-hidden />}
        </Link>
        <h1>Consultar carga</h1>
      </div>

      <form method="get" className="consulta-form" role="search">
        <label className="dev-search consulta-input">
          <Search size={18} strokeWidth={1.75} aria-hidden />
          <input name="code" defaultValue={code} minLength={3} maxLength={80} required autoFocus className="mono" autoCapitalize="characters" spellCheck={false} aria-label="Código do volume ou CTRC" placeholder="Volume ou CTRC" />
        </label>
        <button className="primary">
          <Search size={18} strokeWidth={1.75} aria-hidden className="show-mobile-inline" />
          Consultar
        </button>
      </form>
      {!code && <p className="consulta-help">Código do volume (inteiro ou o começo) ou CTRC de um erro de bipagem, como CGB389898-9. A busca é feita no histórico de cargas.</p>}
      {code ? <RememberSearch code={code} /> : <RecentSearches />}

      {error && <div className="alert error">{error}</div>}

      {results && results.length === 0 && (
        <div className="card consulta-empty">
          <TriangleAlert size={22} strokeWidth={1.75} />
          <strong>Nada encontrado para “{code}”</strong>
          <span className="muted small">Códigos lidos nos coletores com app 0.5.2 ou mais novo, guardados por 1 ano. O CTRC só é encontrado quando apareceu numa mensagem de erro do SSW.</span>
        </div>
      )}

      {groups.map((g, gi) => {
        const open = !g.op.endedAt;
        return (
          <Fragment key={g.op.id}>
          <section className="card consulta-card">
            {gi === 0 && (
              <span className="section-label">
                Encontrado em {groups.length} {groups.length === 1 ? "carga" : "cargas"}
              </span>
            )}
            <div className="consulta-head">
              <span className="consulta-title">
                <strong>{g.op.fnLabel}</strong>
                <span className="consulta-plate">{g.op.plate}</span>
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
                <Link href={`/devices/${g.device.id}`} className="dev-code" aria-label={`Abrir detalhes do coletor ${g.device.name}`}>
                  {g.device.name}
                </Link>
              </dd>
              <dt>Início</dt>
              <dd>{dateTime(g.op.startedAt).replace(", ", " · ")}</dd>
            </dl>
            <Link href={`/operations/${g.device.id}?op=${g.op.id}`} className="button consulta-open">
              Abrir carga <ArrowRight size={18} strokeWidth={2} aria-hidden />
            </Link>

          </section>
          <section className="card consulta-card consulta-reads">
            <div className="consulta-reads-head">
              <h2>Bipagens encontradas</h2>
              <span>{g.hits.length} {g.hits.length === 1 ? "bipagem" : "bipagens"}</span>
            </div>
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
                          {r.error ?? label}
                          {r.shotId && (
                            <a href={`/scan-shots/${r.shotId}`} target="_blank" rel="noopener" className="shot-link">
                              ver print
                            </a>
                          )}
                        </span>
                      </span>
                      <span className="consulta-hit-side">
                        <span>{fmtClock(r.at)}</span>
                        <span className="muted">{r.readQty === null ? "—" : `posição ${fmtQty(r.readQty)}`}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
          </section>
          </Fragment>
        );
      })}
    </div>
  );
}
