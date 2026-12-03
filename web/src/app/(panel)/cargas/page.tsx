import Link from "@/components/Link";
import { api, type OpsHistory } from "@/lib/api";
import { FilterSheet } from "@/components/FilterSheet";
import { dayTime, TZ } from "@/lib/format";

const dayOnly = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });
import { endLabel, fmtDuration, fmtMoney, fmtQty, fmtTime } from "@/lib/opsFormat";
import { PeriodSelect } from "@/components/PeriodSelect";
import { PageHeader } from "@/components/PageHeader";
import { SituacaoSelect } from "./SituacaoSelect";
import { FilterPanel } from "@/components/FilterPanel";
import { ArrowDown, ArrowRight, ChevronLeft, ChevronRight, CircleCheck, CirclePlay, CircleX } from "lucide-react";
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
function Status({ o, iconOnly }: { o: OpsHistory["operations"][number]; iconOnly?: boolean }) {
  const s = StatusParts(o);
  return iconOnly ? (
    <span className={`state ${s.tone}`} role="img" aria-label={s.label} title={s.label}>
      {s.icon}
    </span>
  ) : (
    <span className={`state ${s.tone}`}>
      {s.icon} {s.label}
    </span>
  );
}

function StatusParts(o: OpsHistory["operations"][number]): { tone: string; label: string; icon: React.ReactNode } {
  if (!o.endedAt) return { tone: "info", label: "Em andamento", icon: <CirclePlay size={18} strokeWidth={1.75} aria-hidden /> };
  const label = endLabel(o.endReason, o.endDetail);
  if (o.endReason === "concluded" && o.readQty >= o.totalQty) return { tone: "good", label, icon: <CircleCheck size={18} strokeWidth={1.75} aria-hidden /> };
  if (o.endReason === "concluded") return { tone: "warn", label: "Com divergência", icon: <TriangleAlert size={18} strokeWidth={1.75} /> };
  if (o.endReason === "signal_lost" || o.endReason === "left") return { tone: "warn", label, icon: <TriangleAlert size={18} strokeWidth={1.75} /> };
  return { tone: "bad", label, icon: <CircleX size={18} strokeWidth={1.75} aria-hidden /> };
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

  const count = data.operations.length;
  const filterCount = Object.values(filters).filter(Boolean).length;

  return (
    <div className="stack wide fit-page">
      <PageHeader
        title="Cargas"
        aside={<span>Histórico de bipagens</span>}
        actions={
          <>
            <span className="hide-mobile">
              <PeriodSelect />
            </span>
            <FilterPanel id="cargas-painel" count={filterCount} clearHref="/cargas">
              {filterForm("cargas-filters panel-form")}
            </FilterPanel>
          </>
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
      {/* celular: "Situação: Todas" e Filtros na mesma linha (canvas "Mobile-cargas") */}
      <div className="cargas-mobile-bar">
        <SituacaoSelect
          options={CHIPS.map((c) => ({
            label: c.label,
            href: `/cargas?${qs({ ...filters, status: c.set.status, errors: c.set.errors })}`,
            on: (c.set.status ?? "") === (s.status ?? "") && (c.set.errors ?? "") === (s.errors ?? ""),
          }))}
        />
        <FilterSheet id="cargas-filtros" count={filterCount} closeOnSubmit inline>
          {filterForm("cargas-filters")}
        </FilterSheet>
      </div>

      {count === 0 ? (
        <div className="card muted">{filtered ? "Nenhuma carga com esses filtros." : "Nenhuma carga registrada ainda."}</div>
      ) : (
        <div className="card list-card">
          <div className="list-scroll">
            <table className="gt cargas-gt" style={{ "--cols": "100px 92px minmax(168px,1.3fr) minmax(116px,1fr) 92px 96px 120px 104px 76px 112px", "--gap": "10px", "--row": "61.7px" } as React.CSSProperties}>
              <thead>
                <tr>
                  <th aria-sort="descending" className="sorted">
                    <span>
                      Início <ArrowDown size={14} strokeWidth={2} aria-hidden />
                    </span>
                  </th>
                  <th>Placa</th>
                  <th>Função</th>
                  <th>Colaborador</th>
                  <th>Coletor</th>
                  <th className="r">Volumes</th>
                  <th className="r">Valor da carga</th>
                  <th className="r">Duração</th>
                  <th className="c">Situação</th>
                  <th>
                    <span className="sr-only">Acompanhar</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.operations.map((o) => {
                  const short = o.endedAt && o.endReason === "concluded" && o.readQty < o.totalQty;
                  return (
                    <tr key={o.id}>
                      <td>
                        <Link href={`/operations/${o.device.id}?op=${o.id}`} className="cargas-when">
                          <span>{dayOnly(o.startedAt)}</span>
                          <span className="muted small">{fmtTime(o.startedAt)}</span>
                        </Link>
                      </td>
                      <td className="plate">{o.realPlate || o.plate}</td>
                      <td>{o.fnLabel}</td>
                      <td className="soft">{o.user ?? "—"}</td>
                      <td>
                        <Link href={`/devices/${o.device.id}`} className="dev-code" aria-label={`Abrir detalhes do coletor ${o.device.name}`}>
                          {o.device.name}
                        </Link>
                      </td>
                      <td className={`r num${short ? " warn-text" : ""}`}>
                        {fmtQty(o.readQty)} / {fmtQty(o.totalQty)}
                      </td>
                      <td className="r num">{fmtMoney(o.totalValue)}</td>
                      <td className="r num soft">
                        <span className="dur">
                          {!o.endedAt && <span className="livedot" aria-hidden />}
                          {fmtDuration(o.durationSec)}
                        </span>
                      </td>
                      <td className="c">
                        <Status o={o} iconOnly />
                      </td>
                      <td className="r">
                        {!o.endedAt && (
                          <Link href={`/operations/${o.device.id}`} className="cargas-follow" aria-label="Ver no acompanhamento ao vivo">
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
          {/* celular: um card por carga no lugar da tabela */}
          <ol className="cargas-cards" aria-label="Cargas">
            {data.operations.map((o) => {
              const pct = o.totalQty > 0 ? Math.min(100, (o.readQty / o.totalQty) * 100) : 0;
              const st = StatusParts(o);
              return (
                <li key={o.id} className="carga-card2">
                  <div className="carga-card2-head">
                    <Link href={`/operations/${o.device.id}?op=${o.id}`} className="carga-card2-title">
                      <span className="carga-card2-fn">{o.fnLabel}</span>
                      <span className="carga-card2-when">{dayTime(o.startedAt).replace(" ", " · ")}</span>
                    </Link>
                    <span className={`badge ${st.tone === "good" ? "ok" : st.tone === "info" ? "blue" : st.tone === "warn" ? "warn" : "danger"}`}>
                      <span className="dot" /> {st.label}
                    </span>
                  </div>
                  <div className="carga-card2-meta">
                    <span className="carga-card2-who">
                      <span className="plate">{o.realPlate || o.plate}</span>
                      <span className="user">{o.user ?? "—"}</span>
                    </span>
                    <Link href={`/devices/${o.device.id}`} className="dev-code" aria-label={`Abrir detalhes do coletor ${o.device.name}`}>
                      {o.device.name}
                    </Link>
                  </div>
                  <dl className="carga-card2-facts">
                    <div>
                      <dt>Volumes</dt>
                      <dd>
                        {fmtQty(o.readQty)} / {fmtQty(o.totalQty)}
                      </dd>
                    </div>
                    <div>
                      <dt>Valor</dt>
                      <dd>{fmtMoney(o.totalValue)}</dd>
                    </div>
                    <div>
                      <dt>Duração</dt>
                      <dd>{fmtDuration(o.durationSec)}</dd>
                    </div>
                    {!o.endedAt && (
                      <div className="carga-card2-bar ops-bar" aria-hidden>
                        <span style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </dl>
                  {!o.endedAt && (
                    <Link href={`/operations/${o.device.id}`} className="button carga-card2-follow">
                      Acompanhar ao vivo <ArrowRight size={16} strokeWidth={2} aria-hidden />
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
          <div className="gt-foot gt-pager">
            <span>
              {s.before ? "" : "1 a "}
              {count} {count === 1 ? "carga" : "cargas"}
              {data.next || s.before ? " nesta página" : ""}
            </span>
            <span className="spacer" />
            <nav className="pager" aria-label="Páginas">
              {s.before ? (
                <Link href={`/cargas?${qs(filters)}`} className="button" aria-label="Voltar ao início">
                  <ChevronLeft size={18} strokeWidth={1.75} aria-hidden />
                </Link>
              ) : (
                <span className="button" aria-disabled="true">
                  <ChevronLeft size={18} strokeWidth={1.75} aria-hidden />
                </span>
              )}
              {data.next ? (
                <Link href={`/cargas?${qs({ ...filters, before: data.next })}`} className="button" aria-label="Mais antigas">
                  <ChevronRight size={18} strokeWidth={1.75} aria-hidden />
                </Link>
              ) : (
                <span className="button" aria-disabled="true">
                  <ChevronRight size={18} strokeWidth={1.75} aria-hidden />
                </span>
              )}
            </nav>
          </div>
        </div>
      )}

    </div>
  );
}
