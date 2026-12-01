import Link from "next/link";
import { Minus, Search, TrendingDown, TrendingUp } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { api, type Collaborator } from "@/lib/api";
import { dayTime } from "@/lib/format";
import { fmtKg, fmtQty } from "@/lib/opsFormat";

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
      <span className="mono score-n">{pct}%</span>
      <span className="score-label">{b.label}</span>
      {trend}
    </span>
  );
}

const initials = (u: string) => u.replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase() || "?";

export default async function CollaboratorsPage({ searchParams }: { searchParams: Promise<{ q?: string; days?: string }> }) {
  const sp = await searchParams;
  const days = PERIODS.includes(Number(sp.days) as 7) ? Number(sp.days) : 30;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const data = await api<{ days: number; collaborators: Collaborator[] }>(`/v1/admin/ops/collaborators?${new URLSearchParams({ days: String(days), ...(q ? { q } : {}) })}`);
  const list = data.collaborators;

  const filters = (
    <form method="get" className="collab-filters" role="search">
      <label className="dev-search collab-search">
        <Search size={16} strokeWidth={1.75} aria-hidden />
        <input type="search" name="q" defaultValue={q} placeholder="Buscar colaborador" aria-label="Buscar colaborador (usuário do SSW)" />
      </label>
      <select name="days" defaultValue={String(days)} aria-label="Período">
        {PERIODS.map((d) => (
          <option key={d} value={d}>
            Últimos {d} dias
          </option>
        ))}
      </select>
      <button className="primary">Buscar</button>
    </form>
  );

  return (
    <div className="stack wide fit-page">
      <PageHeader title="Colaboradores" aside={<span>Histórico de cada colaborador</span>} actions={filters} />

      {list.length === 0 ? (
        <div className="card muted">{q ? `Nenhum colaborador com "${q}" nos últimos ${days} dias.` : `Nenhum colaborador com carga nos últimos ${days} dias.`}</div>
      ) : (
        <div className="card list-card">
          <div className="list-scroll collab-table-wrap">
            <table className="dev-table collab-table">
              <thead>
                <tr>
                  <th>Colaborador</th>
                  <th>Último login</th>
                  <th className="r">Cargas</th>
                  <th className="r">Descarregado</th>
                  <th>Score</th>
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
                        <span className="mono">{c.user}</span>
                      </span>
                    </td>
                    <td suppressHydrationWarning>{dayTime(c.lastAt)}</td>
                    <td className="r mono">{fmtQty(c.operations)}</td>
                    <td className="r">
                      <span className="mono">{fmtQty(c.readQty)} vol.</span>
                      <div className="muted small">{fmtKg(c.readKg)}</div>
                    </td>
                    <td>
                      <Score c={c} />
                    </td>
                    <td>{c.device ? <Link href={`/devices/${c.device.id}`} className="mono">{c.device.name}</Link> : <span className="muted">—</span>}</td>
                    <td>
                      {c.lastOperation ? (
                        <>
                          <Link href={`/operations/${c.lastOperation.deviceId}?op=${c.lastOperation.id}`} className="mono">
                            {c.lastOperation.plate}
                          </Link>
                          <div className="muted small" suppressHydrationWarning>
                            {c.lastOperation.fnLabel} · {dayTime(c.lastOperation.startedAt)}
                            {c.lastOperation.open ? " · em andamento" : ""}
                          </div>
                        </>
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
              <li key={c.user} className="card collab-card">
                <div className="collab-card-top">
                  <span className="collab-who">
                    <span className="avatar" aria-hidden>
                      {initials(c.user)}
                    </span>
                    <strong className="mono">{c.user}</strong>
                  </span>
                  <Score c={c} />
                </div>
                <dl className="collab-facts">
                  <div>
                    <dt>Cargas</dt>
                    <dd className="mono">{fmtQty(c.operations)}</dd>
                  </div>
                  <div>
                    <dt>Descarregado</dt>
                    <dd className="mono">{fmtQty(c.readQty)} vol.</dd>
                  </div>
                  <div>
                    <dt>Último login</dt>
                    <dd suppressHydrationWarning>{dayTime(c.lastAt)}</dd>
                  </div>
                </dl>
                <div className="collab-links">
                  {c.device && (
                    <Link href={`/devices/${c.device.id}`} className="mono">
                      {c.device.name}
                    </Link>
                  )}
                  {c.lastOperation && (
                    <Link href={`/operations/${c.lastOperation.deviceId}?op=${c.lastOperation.id}`} className="mono">
                      {c.lastOperation.plate} · {c.lastOperation.fnLabel}
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <div className="list-foot muted small">
            {list.length} {list.length === 1 ? "colaborador" : "colaboradores"} nos últimos {days} dias · score = bipagens aceitas ÷ (aceitas + recusadas pelo SSW),
            comparado aos {days} dias anteriores
          </div>
        </div>
      )}
    </div>
  );
}
