import Link from "next/link";
import { Minus, Search, TrendingDown, TrendingUp } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { api, type Collaborator } from "@/lib/api";
import { relDay } from "@/lib/format";
import { AutoSubmitSelect } from "@/components/AutoSubmitSelect";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { fmtQty } from "@/lib/opsFormat";

const PAGE = 10;
const tons = (kg: number) => `${(kg / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} t`;

export const dynamic = "force-dynamic";
export const metadata = { title: "Colaboradores · Starx Kiosk" };

const PERIODS = [7, 30, 90] as const;

/** Faixas do score (sugestão do brand): Ótimo 85% ou mais, Regular 70–84%, Atenção abaixo de 70%. */
function scoreBand(s: number) {
  return s >= 85 ? { tone: "good", label: "Ótimo" } : s >= 70 ? { tone: "warn", label: "Regular" } : { tone: "bad", label: "Atenção" };
}

function Score({ c }: { c: Collaborator }) {
  if (c.score == null) return <span className="muted">sem bipagem</span>;
  const b = scoreBand(c.score);
  const pct = String(c.score).replace(".", ",");
  const trend =
    c.trend === "up" ? (
      <TrendingUp size={18} strokeWidth={2} className="trend good" role="img" aria-label={`subiu ${String(c.trendDelta).replace(".", ",")} p.p.`} />
    ) : c.trend === "down" ? (
      <TrendingDown size={18} strokeWidth={2} className="trend bad" role="img" aria-label={`caiu ${String(Math.abs(c.trendDelta ?? 0)).replace(".", ",")} p.p.`} />
    ) : c.trend === "flat" ? (
      <Minus size={18} strokeWidth={2} className="trend flat" role="img" aria-label="estável" />
    ) : (
      <span className="trend-none" title="sem período anterior para comparar" />
    );
  return (
    <span className={`score ${b.tone}`} title={`${b.label}: ${c.scans} bipagens aceitas, ${c.scanErrors} recusadas pelo SSW`}>
      <span className="score-bar" aria-hidden>
        <span style={{ width: `${Math.max(4, Math.min(100, c.score))}%` }} />
      </span>
      <span className="score-n">{pct}%</span>
      <span className="sr-only">{b.label}</span>
      {trend}
    </span>
  );
}

function ScoreDot({ c }: { c: Collaborator }) {
  if (c.score == null) return <span className="muted">—</span>;
  const b = scoreBand(c.score);
  return (
    <span className={`score-dot ${b.tone}`} title={b.label}>
      <span aria-hidden>●</span>
      {String(c.score).replace(".", ",")}%
      <span className="sr-only">{b.label}</span>
      {c.trend === "up" ? (
        <TrendingUp size={18} strokeWidth={2} className="trend good" role="img" aria-label="subindo" />
      ) : c.trend === "down" ? (
        <TrendingDown size={18} strokeWidth={2} className="trend bad" role="img" aria-label="descendo" />
      ) : c.trend === "flat" ? (
        <Minus size={18} strokeWidth={2} className="trend flat" role="img" aria-label="estável" />
      ) : null}
    </span>
  );
}

const initials = (u: string) => u.replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase() || "?";

export default async function CollaboratorsPage({ searchParams }: { searchParams: Promise<{ q?: string; days?: string; page?: string }> }) {
  const sp = await searchParams;
  const days = PERIODS.includes(Number(sp.days) as 7) ? Number(sp.days) : 30;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const data = await api<{ days: number; collaborators: Collaborator[] }>(`/v1/admin/ops/collaborators?${new URLSearchParams({ days: String(days), ...(q ? { q } : {}) })}`);
  const all = data.collaborators;
  const pages = Math.max(1, Math.ceil(all.length / PAGE));
  const page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const list = all.slice((page - 1) * PAGE, page * PAGE);
  const href = (n: number) => `/colaboradores?${new URLSearchParams({ ...(q ? { q } : {}), days: String(days), ...(n > 1 ? { page: String(n) } : {}) })}`;

  const filters = (
    <form method="get" className="collab-filters" role="search">
      <label className="dev-search collab-search">
        <Search size={16} strokeWidth={1.75} aria-hidden />
        <input type="search" name="q" defaultValue={q} placeholder="Buscar colaborador" aria-label="Buscar colaborador (usuário do SSW)" />
      </label>
      <label className="period-select">
        <Calendar size={18} strokeWidth={1.75} aria-hidden />
        <AutoSubmitSelect name="days" defaultValue={String(days)} aria-label="Período">
          {PERIODS.map((d) => (
            <option key={d} value={d}>
              Últimos {d} dias
            </option>
          ))}
        </AutoSubmitSelect>
      </label>
    </form>
  );

  return (
    <div className="stack wide fit-page">
      <PageHeader title="Colaboradores" aside={<span>Histórico de cada colaborador</span>} actions={filters} mobilePlain />

      {all.length === 0 ? (
        <div className="card muted">{q ? `Nenhum colaborador com "${q}" nos últimos ${days} dias.` : `Nenhum colaborador com carga nos últimos ${days} dias.`}</div>
      ) : (
        <div className="card list-card">
          <div className="list-scroll collab-table-wrap">
            <table className="gt collab-gt" style={{ "--cols": "minmax(0,1.2fr) 120px 80px 140px 150px 160px minmax(0,1.3fr)", "--gap": "12px", "--row": "68px" } as React.CSSProperties}>
              <thead>
                <tr>
                  <th>Colaborador</th>
                  <th>Último login</th>
                  <th className="r">Cargas</th>
                  <th className="r">Descarregado</th>
                  <th className="score-col">Score</th>
                  <th>Coletor mais usado</th>
                  <th>Última carga bipada</th>
                </tr>
              </thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.user}>
                    <td>
                      <span className="collab-who">
                        <span className="avatar" aria-hidden>
                          {initials(c.user)}
                        </span>
                        <span>{c.user}</span>
                      </span>
                    </td>
                    <td className="soft num" suppressHydrationWarning>
                      {relDay(c.lastAt)}
                    </td>
                    <td className="r num">{fmtQty(c.operations)}</td>
                    <td className="r two-line">
                      <span>{fmtQty(c.readQty)} vol.</span>
                      <span className="sub">{tons(c.readKg)}</span>
                    </td>
                    <td className="score-col">
                      <Score c={c} />
                    </td>
                    <td>{c.device ? <Link href={`/devices/${c.device.id}`} className="dev-code" aria-label={`Abrir detalhes do coletor ${c.device.name}`}>{c.device.name}</Link> : <span className="muted">—</span>}</td>
                    <td>
                      {c.lastOperation ? (
                        <Link href={`/operations/${c.lastOperation.deviceId}?op=${c.lastOperation.id}`} className="last-load" aria-label={`Abrir carga ${c.lastOperation.plate}, ${c.lastOperation.fnLabel}`}>
                          <span className="plate">{c.lastOperation.plate}</span>
                          <span className="sub" suppressHydrationWarning>
                            {c.lastOperation.fnLabel} · {relDay(c.lastOperation.startedAt)}
                            {c.lastOperation.open ? " · em andamento" : ""}
                          </span>
                        </Link>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* celular: um card por colaborador */}
          <ul className="collab-cards">
            {list.map((c) => (
              <li key={c.user} className="collab-card2">
                <div className="collab-card2-head">
                  <span className="avatar" aria-hidden>
                    {initials(c.user)}
                  </span>
                  <span className="collab-card2-who">
                    <span className="collab-card2-name">{c.user}</span>
                    <span className="collab-card2-sub" suppressHydrationWarning>
                      Último login · {relDay(c.lastAt)}
                    </span>
                  </span>
                </div>
                <dl className="collab-card2-facts">
                  <div>
                    <dt>Cargas</dt>
                    <dd>{fmtQty(c.operations)}</dd>
                  </div>
                  <div>
                    <dt>Descarregado</dt>
                    <dd>{fmtQty(c.readQty)} vol.</dd>
                  </div>
                  <div>
                    <dt>Score</dt>
                    <dd>
                      <ScoreDot c={c} />
                    </dd>
                  </div>
                </dl>
                <div className="collab-card2-links">
                  {c.lastOperation ? (
                    <Link href={`/operations/${c.lastOperation.deviceId}?op=${c.lastOperation.id}`} aria-label={`Abrir carga ${c.lastOperation.plate}`}>
                      <span className="plate">{c.lastOperation.plate}</span>
                      <span className="when" suppressHydrationWarning>
                        {relDay(c.lastOperation.startedAt)}
                      </span>
                    </Link>
                  ) : (
                    <span />
                  )}
                  {c.device && (
                    <Link href={`/devices/${c.device.id}`} className="dev" aria-label={`Abrir detalhes do coletor ${c.device.name}`}>
                      {c.device.name}
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <div className="gt-foot gt-pager">
            <span title={`Score = bipagens aceitas ÷ (aceitas + recusadas pelo SSW), comparado aos ${days} dias anteriores`}>
              {(page - 1) * PAGE + 1} a {(page - 1) * PAGE + list.length} de {all.length} {all.length === 1 ? "colaborador" : "colaboradores"}
            </span>
            <span className="spacer" />
            {pages > 1 && (
              <nav className="pager" aria-label="Páginas">
                {page > 1 ? (
                  <Link href={href(page - 1)} className="button" aria-label="Página anterior">
                    <ChevronLeft size={18} strokeWidth={1.75} aria-hidden />
                  </Link>
                ) : (
                  <span className="button" aria-disabled="true">
                    <ChevronLeft size={18} strokeWidth={1.75} aria-hidden />
                  </span>
                )}
                <span className="pager-label small">
                  Página {page} de {pages}
                </span>
                {page < pages ? (
                  <Link href={href(page + 1)} className="button" aria-label="Próxima página">
                    <ChevronRight size={18} strokeWidth={1.75} aria-hidden />
                  </Link>
                ) : (
                  <span className="button" aria-disabled="true">
                    <ChevronRight size={18} strokeWidth={1.75} aria-hidden />
                  </span>
                )}
              </nav>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
