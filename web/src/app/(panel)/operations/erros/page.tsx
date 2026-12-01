import Link from "next/link";
import { FilterSheet } from "@/components/FilterSheet";
import { api, type OpsScanErrors } from "@/lib/api";
import { dayTime, relDay, TZ } from "@/lib/format";
import { fmtClock, localDay } from "@/lib/opsFormat";
import { PageHeader } from "@/components/PageHeader";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { TriangleAlert } from "@/components/animate-ui/icons/triangle-alert";

export const dynamic = "force-dynamic";

type Search = { type?: string; user?: string; device?: string; plate?: string; from?: string; to?: string; page?: string };

/** Erros por página (canvas: 10) e tipos de erro abertos no resumo (o resto fica em "mais tipos"). */
const PAGE_SIZE = 10;
const TYPES_OPEN = 6;

function qs(s: Search) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(s)) if (v) p.set(k, v);
  return p.toString();
}

const dayBR = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });
const ymdBR = (ymd: string) => ymd.split("-").reverse().join("/");
/** Dia (AAAA-MM-DD, fuso da operação) de n dias atrás. */
function dayOffset(n: number) {
  return localDay(new Date(Date.now() - n * 86_400_000).toISOString());
}

/**
 * Erros de bipagem (canvas "Erros-bipagem"): filtros fixos à esquerda, erros por tipo (clique filtra o histórico) e o
 * histórico de erros com a mensagem exata do SSW, o código, o colaborador, a carga e o coletor.
 */
export default async function ScanErrorsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const s = await searchParams;
  const filters = { type: s.type, user: s.user, device: s.device, plate: s.plate, from: s.from, to: s.to };
  const pageNo = Math.max(1, Number(s.page) || 1);
  const data = await api<OpsScanErrors>(`/v1/admin/ops/scan-errors?${qs({ ...filters, page: String(pageNo), size: String(PAGE_SIZE) } as Search)}`);
  const count = typeof data.total === "number" ? data.total : data.errors.length;
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const href = (n: number) => `/operations/erros?${qs({ ...filters, page: n > 1 ? String(n) : undefined })}`;
  const filtered = Object.values(filters).some(Boolean);
  const total = data.types.reduce((n, t) => n + t.count, 0);
  const types = s.type && !data.types.some((t) => t.type === s.type) ? [...data.types, { type: s.type, message: s.type, count: 0, lastAt: "" }] : data.types;
  // período mostrado ao lado de "Erros por tipo" (sem filtro de data a API olha os últimos 7 dias)
  const today = dayOffset(0);
  const weekAgo = dayOffset(6);
  const range = `${ymdBR(s.from ?? weekAgo)} a ${ymdBR(s.to ?? today)}`;
  const preset = (days: number) => {
    const from = dayOffset(days - 1);
    const on = s.from === from && (!s.to || s.to === today);
    return (
      <Link key={days} href={`/operations/erros?${qs({ ...filters, from, to: today })}`} className={`chip${on ? " on" : ""}`} aria-current={on ? "true" : undefined}>
        {days === 1 ? "Hoje" : `${days} dias`}
      </Link>
    );
  };

  const filterForm = (cls: string) => (
    <form className={cls} method="get" role="search">
      <div className="filter-field">
        <span className="section-label">Período</span>
        <div className="chips-row">{[1, 7, 30].map(preset)}</div>
      </div>
      <div className="two-fields">
        <label>
          De
          <input type="date" name="from" defaultValue={s.from ?? ""} />
        </label>
        <label>
          Até
          <input type="date" name="to" defaultValue={s.to ?? ""} />
        </label>
      </div>
      <label>
        Tipo de erro
        <select name="type" defaultValue={s.type ?? ""}>
          <option value="">Todos os tipos</option>
          {types.map((t) =>
            t.type ? (
              <option key={t.type} value={t.type}>
                {t.message ?? t.type} ({t.count})
              </option>
            ) : null,
          )}
        </select>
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
        Coletor
        <select name="device" defaultValue={s.device ?? ""}>
          <option value="">Todos</option>
          {data.devices.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Placa
        <input name="plate" defaultValue={s.plate ?? ""} placeholder="Ex.: QBX-4F21" maxLength={20} autoComplete="off" />
      </label>
      <div className="cargas-actions">
        <button className="primary">Filtrar</button>
      </div>
    </form>
  );

  const typeItem = (t: OpsScanErrors["types"][number]) => {
    const active = s.type === t.type;
    const share = total ? Math.round((t.count / total) * 100) : 0;
    return (
      <li key={t.type ?? "?"}>
        <Link href={`/operations/erros?${qs({ ...filters, type: active ? undefined : (t.type ?? undefined), page: undefined })}`} className={active ? "active" : undefined} aria-current={active ? "true" : undefined}>
          <TriangleAlert size={18} strokeWidth={1.75} className="error-type-ico" />
          <span className="error-type-msg">{t.message ?? "sem mensagem"}</span>
          <span className="error-type-n mono">{t.count}</span>
          <span className="error-type-share" aria-label={`${share}% dos erros`}>
            <span className="error-type-bar" aria-hidden>
              <span style={{ width: `${total ? Math.max(1, (t.count / total) * 100) : 0}%` }} />
            </span>
            <span className="mono small">{share}%</span>
          </span>
          <span className="error-type-last">{t.lastAt ? relDay(t.lastAt) : "—"}</span>
          <ChevronRight size={16} strokeWidth={1.75} aria-hidden className="quick-chev" />
        </Link>
      </li>
    );
  };
  const open = data.types.slice(0, TYPES_OPEN);
  const rest = data.types.slice(TYPES_OPEN);
  const chosen = rest.find((t) => t.type === s.type);

  return (
    <div className="dev-layout errors-layout">
      <aside className="dev-filters" aria-label="Filtros">
        <div className="dev-filters-head">
          <h2>Filtros</h2>
          {filtered ? (
            <Link href="/operations/erros" className="link-button strong">
              Limpar
            </Link>
          ) : (
            <span className="link-button strong muted">Limpar</span>
          )}
        </div>
        {filterForm("panel-form")}
      </aside>

      <div className="stack dev-main">
        <PageHeader title="Erros de bipagem" />

        {data.types.length > 0 && (
          <section className="stack" style={{ gap: 10 }}>
            <div className="section-head">
              <h2>Erros por tipo</h2>
              <span className="muted">{range}</span>
            </div>
            <div className="card list-card">
              <div className="error-types-head" aria-hidden>
                <span />
                <span>Mensagem do erro</span>
                <span className="r">Ocorrências</span>
                <span>Participação</span>
                <span>Última vez</span>
                <span />
              </div>
              <ul className="error-types">
                {open.map(typeItem)}
                {chosen && typeItem(chosen)}
              </ul>
              {rest.length > 0 && (
                <details className="error-types-more">
                  <summary className="small">
                    mais {rest.length} {rest.length === 1 ? "tipo" : "tipos"} de erro
                  </summary>
                  <ul className="error-types">{rest.filter((t) => t !== chosen).map(typeItem)}</ul>
                </details>
              )}
              <div className="list-foot muted small">
                <span>Clique em um tipo para filtrar o histórico</span>
                <span className="spacer" />
                <span>Total: {total}</span>
              </div>
            </div>
          </section>
        )}

        <section className="stack" style={{ gap: 10 }}>
          <div className="section-head">
            <h2>Histórico de erros</h2>
            <span className="muted">
              {count} {count === 1 ? "ocorrência" : "ocorrências"}
            </span>
          </div>
          {data.errors.length === 0 ? (
            <div className="card muted">
              {pageNo > 1 && count > 0 ? (
                <>
                  Esta página não existe mais. <Link href={href(1)}>Voltar à primeira</Link>.
                </>
              ) : filtered ? (
                "Nenhum erro com esses filtros."
              ) : (
                "Nenhum erro de bipagem nos últimos 7 dias."
              )}
            </div>
          ) : (
            <div className="card list-card">
              <div className="list-scroll">
                <table className="cargas-table dev-table">
                  <thead>
                    <tr>
                      <th aria-sort="descending" className="sorted">
                        Data e hora
                      </th>
                      <th>Mensagem do SSW</th>
                      <th>Código bipado</th>
                      <th>Colaborador</th>
                      <th>Carga</th>
                      <th>Coletor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.errors.map((e, i) => (
                      <tr key={`${e.at}-${i}`}>
                        <td>
                          <span className="cargas-when">
                            <span>{dayBR(e.at)}</span>
                            <span className="muted small mono">{fmtClock(e.at)}</span>
                          </span>
                        </td>
                        <td>
                          {e.message ?? <span className="muted">sem mensagem</span>}
                          {e.shotId && (
                            <a href={`/scan-shots/${e.shotId}`} target="_blank" rel="noopener" className="shot-link small">
                              ver print
                            </a>
                          )}
                        </td>
                        <td className="mono">{e.code || "—"}</td>
                        <td>{e.operation?.user ?? <span className="muted">—</span>}</td>
                        <td>
                          {e.operation ? (
                            <Link href={`/operations/${e.device.id}?op=${e.operation.id}`} className="cargas-when">
                              <span className="mono">{e.operation.realPlate || e.operation.plate}</span>
                              <span className="muted small">{e.operation.fnLabel}</span>
                            </Link>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                        <td>
                          <Link href={`/devices/${e.device.id}`} className="mono">
                            {e.device.name}
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {/* celular: um card por erro no lugar da tabela */}
              <ol className="cargas-cards" aria-label="Erros de bipagem">
                {data.errors.map((e, i) => (
                  <li key={`${e.at}-${i}`} className="carga-card">
                    <Link href={e.operation ? `/operations/${e.device.id}?op=${e.operation.id}` : `/devices/${e.device.id}`} className="carga-card-link">
                      <span className="mono">{e.code}</span>
                      <span className="carga-fn">{e.operation ? `${e.operation.fnLabel} · ${e.operation.realPlate || e.operation.plate}` : e.device.name}</span>
                    </Link>
                    <div className="bad small">{e.message ?? "sem mensagem"}</div>
                    <div className="carga-meta muted small">
                      {dayTime(e.at)}
                      {e.operation?.user && ` · ${e.operation.user}`} · {e.device.name}
                    </div>
                  </li>
                ))}
              </ol>
              <div className="list-foot">
                <span className="muted small">
                  {(pageNo - 1) * PAGE_SIZE + 1} a {(pageNo - 1) * PAGE_SIZE + data.errors.length} de {count} {count === 1 ? "erro" : "erros"}
                </span>
                <span className="spacer" />
                {pages > 1 && (
                  <nav className="pager" aria-label="Páginas">
                    {pageNo > 1 ? (
                      <Link href={href(pageNo - 1)} className="button" aria-label="Página anterior">
                        <ChevronLeft size={18} strokeWidth={1.75} aria-hidden />
                      </Link>
                    ) : (
                      <span className="button" aria-disabled="true">
                        <ChevronLeft size={18} strokeWidth={1.75} aria-hidden />
                      </span>
                    )}
                    <span className="pager-label small">
                      Página {pageNo} de {pages}
                    </span>
                    {pageNo < pages ? (
                      <Link href={href(pageNo + 1)} className="button" aria-label="Próxima página">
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
        </section>
      </div>

      <FilterSheet id="erros-filtros" count={Object.values(filters).filter(Boolean).length} closeOnSubmit>
        {filterForm("cargas-filters")}
      </FilterSheet>
    </div>
  );
}
