import Link from "next/link";
import { api, type OpsHistory } from "@/lib/api";
import { FilterSheet } from "@/components/FilterSheet";
import { dateTime, dayTime } from "@/lib/format";
import { endLabel, fmtDuration, fmtMoney, fmtQty, localDay } from "@/lib/opsFormat";
import { PageHeader } from "@/components/PageHeader";
import { FilterPanel } from "@/components/FilterPanel";
import { ArrowRight, CircleCheck, CirclePlay, CircleX } from "lucide-react";
import { TriangleAlert } from "@/components/animate-ui/icons/triangle-alert";

export const dynamic = "force-dynamic";

type Search = { plate?: string; user?: string; fn?: string; status?: string; errors?: string; from?: string; to?: string; before?: string };

const STATUS: { value: string; label: string }[] = [
  { value: "open", label: "Em andamento" },
  { value: "concluded", label: "Concluída" },
  { value: "interrupted", label: "Interrompida" },
  { value: "left", label: "Saiu sem concluir" },
  { value: "replaced", label: "Trocou de placa" },
  { value: "signal_lost", label: "Perdeu o sinal" },
];

function qs(s: Search) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(s)) if (v) p.set(k, v);
  return p.toString();
}

/** Situação com ícone e texto (a forma muda com o estado, não só a cor). */
function Status({ o }: { o: OpsHistory["operations"][number] }) {
  if (!o.endedAt)
    return (
      <span className="state info">
        <CirclePlay size={18} strokeWidth={1.75} aria-hidden /> Em andamento
      </span>
    );
  const label = endLabel(o.endReason, o.endDetail);
  if (o.endReason === "concluded" && o.readQty >= o.totalQty)
    return (
      <span className="state good">
        <CircleCheck size={18} strokeWidth={1.75} aria-hidden /> {label}
      </span>
    );
  if (o.endReason === "concluded")
    return (
      <span className="state warn">
        <TriangleAlert size={18} strokeWidth={1.75} /> Com divergência
      </span>
    );
  if (o.endReason === "signal_lost" || o.endReason === "left")
    return (
      <span className="state warn">
        <TriangleAlert size={18} strokeWidth={1.75} /> {label}
      </span>
    );
  return (
    <span className="state bad">
      <CircleX size={18} strokeWidth={1.75} aria-hidden /> {label}
    </span>
  );
}

/** Atalhos de situação acima da tabela (equivalem ao filtro do painel). */
const CHIPS: { label: string; set: Partial<Search> }[] = [
  { label: "Todas", set: {} },
  { label: "Em andamento", set: { status: "open" } },
  { label: "Concluídas", set: { status: "concluded" } },
  { label: "Com erros de bipagem", set: { errors: "with" } },
  { label: "Interrompidas", set: { status: "interrupted" } },
];

/** Histórico de todas as cargas: placa, função, colaborador, coletor, volumes, duração e situação. */
export default async function CargasPage({ searchParams }: { searchParams: Promise<Search> }) {
  const s = await searchParams;
  const filters = { plate: s.plate, user: s.user, fn: s.fn, status: s.status, errors: s.errors, from: s.from, to: s.to };
  const data = await api<OpsHistory>(`/v1/admin/ops/operations?${qs({ ...filters, before: s.before })}`);
  const filtered = Object.values(filters).some(Boolean);

  // o mesmo formulário (GET) no card do desktop e na folha de filtros do celular
  const filterForm = (cls: string) => (
        <form className={cls} method="get" role="search">
          <label>
            Placa
            <input name="plate" defaultValue={s.plate ?? ""} placeholder="ABC1D23" maxLength={20} autoComplete="off" />
          </label>
          <label>
            Colaborador
            <select name="user" defaultValue={s.user ?? ""}>
              <option value="">Todos</option>
              {data.users.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </label>
          <label>
            Função
            <select name="fn" defaultValue={s.fn ?? ""}>
              <option value="">Todas</option>
              {data.functions.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Situação
            <select name="status" defaultValue={s.status ?? ""}>
              <option value="">Todas</option>
              {STATUS.map((x) => (
                <option key={x.value} value={x.value}>
                  {x.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Erros de bipagem
            <select name="errors" defaultValue={s.errors ?? ""}>
              <option value="">Todas</option>
              <option value="with">Com erros</option>
              <option value="without">Sem erros</option>
            </select>
          </label>
          <label>
            De
            <input type="date" name="from" defaultValue={s.from ?? ""} />
          </label>
          <label>
            Até
            <input type="date" name="to" defaultValue={s.to ?? ""} />
          </label>
          <div className="cargas-actions">
            <button className="primary">Ver cargas</button>
            {filtered && (
              <Link href="/cargas" className="link-button">
                limpar
              </Link>
            )}
          </div>
        </form>
  );

  return (
    <div className="stack wide fit-page">
      <PageHeader
        title="Cargas"
        actions={
          <FilterPanel id="cargas-painel" count={Object.values(filters).filter(Boolean).length} clearHref="/cargas">
            {filterForm("cargas-filters panel-form")}
          </FilterPanel>
        }
      />
      <nav className="chips chips-desktop" aria-label="Situação">
        {CHIPS.map((c) => {
          const on = (c.set.status ?? "") === (s.status ?? "") && (c.set.errors ?? "") === (s.errors ?? "");
          return (
            <Link key={c.label} href={`/cargas?${qs({ ...filters, status: c.set.status, errors: c.set.errors })}`} className={`chip${on ? " on" : ""}`} aria-current={on ? "page" : undefined}>
              {c.label}
            </Link>
          );
        })}
      </nav>

      {data.operations.length === 0 ? (
        <div className="card muted">{filtered ? "Nenhuma carga com esses filtros." : "Nenhuma carga registrada ainda."}</div>
      ) : (
        <div className="card list-card">
          <div className="list-scroll">
            <table className="cargas-table dev-table">
              <thead>
                <tr>
                  <th>Início</th>
                  <th>Placa</th>
                  <th className="hide-sm">Função</th>
                  <th>Colaborador</th>
                  <th className="hide-sm">Coletor</th>
                  <th style={{ textAlign: "right" }}>Volumes</th>
                  <th className="hide-sm" style={{ textAlign: "right" }}>
                    Valor
                  </th>
                  <th className="hide-sm" style={{ textAlign: "right" }}>
                    Duração
                  </th>
                  <th>Situação</th>
                  <th className="hide-sm">
                    <span className="sr-only">Acompanhar</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.operations.map((o) => {
                  const pct = o.totalQty > 0 ? Math.min(100, (o.readQty / o.totalQty) * 100) : 0;
                  return (
                    <tr key={o.id}>
                      <td className="mono">
                        <Link href={`/operations/${o.device.id}?op=${o.id}`} className="cargas-link">
                          {dateTime(o.startedAt)}
                        </Link>
                      </td>
                      <td>
                        <span className="ops-plate mono">{o.realPlate || o.plate}</span>
                        {o.realPlate && o.realPlate !== o.plate && <div className="muted small mono">{o.plate}</div>}
                      </td>
                      <td className="hide-sm">
                        {o.fnLabel}
                        {o.units.length > 0 && <div className="muted small">{o.units.join(" · ")}</div>}
                      </td>
                      <td>{o.user ? <span className="mono">{o.user}</span> : <span className="muted">—</span>}</td>
                      <td className="hide-sm">
                        <Link href={`/devices/${o.device.id}`} className="mono small">
                          {o.device.name}
                        </Link>
                        {o.branch && <div className="muted small">{o.branch}</div>}
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <span className="mono">
                          {fmtQty(o.readQty)}/{fmtQty(o.totalQty)}
                        </span>
                        <div className="ops-bar cargas-bar" aria-hidden>
                          <span style={{ width: `${pct}%` }} />
                        </div>
                      </td>
                      <td className="hide-sm mono" style={{ textAlign: "right" }}>
                        {fmtMoney(o.totalValue)}
                      </td>
                      <td className="hide-sm mono" style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        {fmtDuration(o.durationSec)}
                      </td>
                      <td>
                        <Status o={o} />
                        {o.scanErrors > 0 && (
                          <div>
                            <Link
                              href={`/operations/erros?${new URLSearchParams({ device: o.device.id, plate: o.plate, from: localDay(o.startedAt), to: localDay(o.endedAt ?? new Date().toISOString()) })}`}
                              className="small bad"
                            >
                              {o.scanErrors} {o.scanErrors === 1 ? "erro" : "erros"} na bipagem
                            </Link>
                          </div>
                        )}
                      </td>
                      <td className="hide-sm">
                        {!o.endedAt && (
                          <Link href={`/operations/${o.device.id}`} className="cargas-follow">
                            Acompanhar <ArrowRight size={16} strokeWidth={2} aria-hidden />
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {/* celular e tablet (abaixo de 768 px): um card por carga no lugar da tabela, sem rolagem lateral */}
          <ol className="cargas-cards" aria-label="Cargas">
            {data.operations.map((o) => {
              const pct = o.totalQty > 0 ? Math.min(100, (o.readQty / o.totalQty) * 100) : 0;
              return (
                <li key={o.id} className="carga-card">
                  {/*
                    Só o que identifica a carga de relance: placa e função | início e colaborador | volumes e situação.
                    Valor, duração, coletor, unidades e filial ficam no detalhe (o card todo abre a carga, via ::after)
                    e na tabela do desktop.
                  */}
                  <Link href={`/operations/${o.device.id}?op=${o.id}`} className="carga-card-link">
                    <span className="ops-plate mono">{o.realPlate || o.plate}</span>
                    <span className="carga-fn">{o.fnLabel}</span>
                  </Link>
                  <div className="carga-meta muted small">
                    {dayTime(o.startedAt)}
                    {o.user && ` · ${o.user}`}
                  </div>
                  <div className="carga-line carga-qty">
                    <span className="mono">
                      {fmtQty(o.readQty)}/{fmtQty(o.totalQty)}
                    </span>
                    <div className="ops-bar" aria-hidden>
                      <span style={{ width: `${pct}%` }} />
                    </div>
                    <span className="carga-right">
                      <Status o={o} />
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="list-foot">
            <span className="muted small">
              {data.operations.length} {data.operations.length === 1 ? "carga" : "cargas"}
              {data.next || s.before ? " nesta página" : ""}
            </span>
            <span className="spacer" />
            {s.before && (
              <Link href={`/cargas?${qs(filters)}`} className="link-button">
                voltar ao início
              </Link>
            )}
            {data.next && (
              <Link href={`/cargas?${qs({ ...filters, before: data.next })}`} className="button">
                Mais antigas
              </Link>
            )}
          </div>
        </div>
      )}

      {/* celular: barra "Filtros" no pé da tela (a lista fica em cima); o toque abre a folha com o formulário */}
      <FilterSheet id="cargas-filtros" count={Object.values(filters).filter(Boolean).length} closeOnSubmit>
        {filterForm("cargas-filters")}
      </FilterSheet>
    </div>
  );
}
