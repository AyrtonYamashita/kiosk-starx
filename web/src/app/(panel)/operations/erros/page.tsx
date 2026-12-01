import Link from "next/link";
import { FilterSheet } from "@/components/FilterSheet";
import { api, type OpsScanErrors } from "@/lib/api";
import { dateTime, dayTime } from "@/lib/format";
import { PageHeader } from "@/components/PageHeader";
import { ChevronRight } from "lucide-react";
import { TriangleAlert } from "@/components/animate-ui/icons/triangle-alert";

export const dynamic = "force-dynamic";

type Search = { type?: string; user?: string; device?: string; plate?: string; from?: string; to?: string; page?: string };

/** Erros por página e tipos de erro que aparecem abertos no resumo (o resto fica em "mais tipos"). */
const PAGE_SIZE = 25;
const TYPES_OPEN = 6;

/** Números de página em volta da atual: 1 … 4 5 [6] 7 8 … 20. */
function pageWindow(page: number, pages: number): (number | null)[] {
  const out: (number | null)[] = [];
  for (let n = 1; n <= pages; n++) {
    if (n === 1 || n === pages || Math.abs(n - page) <= 2) out.push(n);
    else if (out[out.length - 1] !== null) out.push(null);
  }
  return out;
}

function qs(s: Search) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(s)) if (v) p.set(k, v);
  return p.toString();
}

/**
 * Erros de bipagem: cada código que o SSW recusou, com a mensagem exata que apareceu na tela do coletor. Filtra por
 * tipo de erro (a mesma mensagem, mesmo com números diferentes), colaborador, coletor, placa e período.
 */
export default async function ScanErrorsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const s = await searchParams;
  const filters = { type: s.type, user: s.user, device: s.device, plate: s.plate, from: s.from, to: s.to };
  const pageNo = Math.max(1, Number(s.page) || 1);
  const data = await api<OpsScanErrors>(`/v1/admin/ops/scan-errors?${qs({ ...filters, page: String(pageNo), size: String(PAGE_SIZE) } as Search)}`);
  // API anterior (sem total): uma página só, com o que veio
  const count = typeof data.total === "number" ? data.total : data.errors.length;
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const href = (n: number) => `/operations/erros?${qs({ ...filters, page: n > 1 ? String(n) : undefined })}`;
  const filtered = Object.values(filters).some(Boolean);
  const period = s.from || s.to ? "no período" : "nos últimos 7 dias";
  const total = data.types.reduce((n, t) => n + t.count, 0);
  // o tipo escolhido pode não estar no resumo (ex.: link antigo): continua na lista de escolha
  const types = s.type && !data.types.some((t) => t.type === s.type) ? [...data.types, { type: s.type, message: s.type, count: 0, lastAt: "" }] : data.types;

  const filterForm = (cls: string) => (
    <form className={cls} method="get" role="search">
      <label className="span-2">
        Tipo de erro
        <select name="type" defaultValue={s.type ?? ""}>
          <option value="">Todos</option>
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
        <input name="plate" defaultValue={s.plate ?? ""} placeholder="ABC1D23" maxLength={20} autoComplete="off" />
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
        <button className="primary">Filtrar</button>
        {filtered && (
          <Link href="/operations/erros" className="link-button">
            limpar
          </Link>
        )}
      </div>
    </form>
  );

  return (
    <div className="stack wide">
      <PageHeader
        title="Erros de bipagem"
        sub="Códigos que o SSW recusou, com a mensagem exata que apareceu no coletor. Eles não entram nos volumes lidos da carga: quem não contou foi o próprio SSW."
      />

      <div className="dev-layout errors-layout">
      <aside className="dev-filters" aria-label="Filtros">
        <div className="dev-filters-head">
          <h2>Filtros</h2>
          {filtered && (
            <Link href="/operations/erros" className="link-button strong">
              Limpar
            </Link>
          )}
        </div>
        {filterForm("panel-form")}
      </aside>
      <div className="stack dev-main">

      {data.types.length > 0 && (
        <section className="stack" style={{ gap: 10 }}>
          <div className="section-head">
            <h2>Erros por tipo</h2>
            <span className="muted">
              {total} {total === 1 ? "erro" : "erros"} {period}
              {s.type ? " (todos os tipos)" : ""}
            </span>
          </div>
          <div className="card list-card">
          {(() => {
            const item = (t: OpsScanErrors["types"][number]) => {
              const active = s.type === t.type;
              return (
                <li key={t.type ?? "?"}>
                  <Link
                    href={`/operations/erros?${qs({ ...filters, type: active ? undefined : (t.type ?? undefined) })}`}
                    className={active ? "active" : undefined}
                    aria-current={active ? "true" : undefined}
                  >
                    <TriangleAlert size={18} strokeWidth={1.75} className="error-type-ico" />
                    <span className="error-type-msg">{t.message ?? "sem mensagem"}</span>
                    <span className="error-type-n mono">{t.count}</span>
                    <span className="error-type-share" aria-label={`${total ? Math.round((t.count / total) * 100) : 0}% dos erros`}>
                      <span className="error-type-bar" aria-hidden>
                        <span style={{ width: `${total ? Math.max(1, (t.count / total) * 100) : 0}%` }} />
                      </span>
                      <span className="mono small">{total ? Math.round((t.count / total) * 100) : 0}%</span>
                    </span>
                    <span className="muted small error-type-last">{dayTime(t.lastAt)}</span>
                    <ChevronRight size={16} strokeWidth={1.75} aria-hidden className="quick-chev" />
                  </Link>
                </li>
              );
            };
            const open = data.types.slice(0, TYPES_OPEN);
            const rest = data.types.slice(TYPES_OPEN);
            // o tipo escolhido fica sempre à vista
            const chosen = rest.find((t) => t.type === s.type);
            return (
              <>
                <ul className="error-types">
                  {open.map(item)}
                  {chosen && item(chosen)}
                </ul>
                {rest.length > 0 && (
                  <details className="error-types-more">
                    <summary className="small">
                      mais {rest.length} {rest.length === 1 ? "tipo" : "tipos"} de erro
                    </summary>
                    <ul className="error-types">{rest.filter((t) => t !== chosen).map(item)}</ul>
                  </details>
                )}
                <div className="list-foot muted small">Clique em um tipo para filtrar o histórico</div>
              </>
            );
          })()}
          </div>
        </section>
      )}

      {data.errors.length === 0 ? (
        <div className="card muted">{pageNo > 1 && count > 0 ? (
            <>
              Esta página não existe mais. <Link href={href(1)}>Voltar à primeira</Link>.
            </>
          ) : filtered ? (
            "Nenhum erro com esses filtros."
          ) : (
            "Nenhum erro de bipagem nos últimos 7 dias."
          )}</div>
      ) : (
        <section className="stack" style={{ gap: 10 }}>
        <div className="section-head">
          <h2>Histórico de erros</h2>
          <span className="muted">
            {count} {count === 1 ? "ocorrência" : "ocorrências"}
          </span>
        </div>
        <div className="card list-card">
          <div className="list-scroll">
            <table className="cargas-table dev-table">
              <thead>
                <tr>
                  <th>Quando</th>
                  <th>Mensagem do SSW</th>
                  <th>Código</th>
                  <th>Colaborador</th>
                  <th className="hide-sm">Carga</th>
                  <th className="hide-sm">Coletor</th>
                </tr>
              </thead>
              <tbody>
                {data.errors.map((e, i) => (
                  <tr key={`${e.at}-${i}`}>
                    <td className="mono">{dateTime(e.at)}</td>
                    <td>
                      {e.message ?? <span className="muted">sem mensagem</span>}
                      {e.shotId && (
                        <a href={`/scan-shots/${e.shotId}`} target="_blank" rel="noopener" className="shot-link small">
                          ver print
                        </a>
                      )}
                    </td>
                    <td className="mono">
                      <Link href={`/operations/codigo?code=${encodeURIComponent(e.code)}`}>{e.code}</Link>
                    </td>
                    <td>{e.operation?.user ? <span className="mono">{e.operation.user}</span> : <span className="muted">—</span>}</td>
                    <td className="hide-sm">
                      {e.operation ? (
                        <Link href={`/operations/${e.device.id}?op=${e.operation.id}`}>
                          {e.operation.fnLabel} · <span className="mono">{e.operation.realPlate || e.operation.plate}</span>
                        </Link>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td className="hide-sm">
                      <Link href={`/devices/${e.device.id}`} className="mono small">
                        {e.device.name}
                      </Link>
                      {e.operation?.branch && <div className="muted small">{e.operation.branch}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* celular e tablet: um card por erro no lugar da tabela */}
          <ol className="cargas-cards" aria-label="Erros de bipagem">
            {data.errors.map((e, i) => (
              <li key={`${e.at}-${i}`} className="carga-card">
                <Link href={e.operation ? `/operations/${e.device.id}?op=${e.operation.id}` : `/devices/${e.device.id}`} className="carga-card-link">
                  <span className="mono">{e.code}</span>
                  <span className="carga-fn">{e.operation ? `${e.operation.fnLabel} · ${e.operation.realPlate || e.operation.plate}` : e.device.name}</span>
                </Link>
                <div className="bad small">{e.message ?? "sem mensagem"}</div>
                {e.shotId && (
                        <a href={`/scan-shots/${e.shotId}`} target="_blank" rel="noopener" className="shot-link small">
                          ver print
                        </a>
                      )}
                <div className="carga-meta muted small">
                  {dayTime(e.at)}
                  {e.operation?.user && ` · ${e.operation.user}`} · {e.device.name}
                </div>
              </li>
            ))}
          </ol>
          <div className="list-foot">
            <span className="muted small">
              {(pageNo - 1) * PAGE_SIZE + 1}–{(pageNo - 1) * PAGE_SIZE + data.errors.length} de {count} {count === 1 ? "erro" : "erros"}
            </span>
            <span className="spacer" />
            {pages > 1 && (
              <nav className="pager" aria-label="Páginas">
                {pageNo > 1 ? (
                  <Link href={href(pageNo - 1)} className="button" aria-label="Página anterior">
                    ‹
                  </Link>
                ) : (
                  <span className="button" aria-disabled="true">
                    ‹
                  </span>
                )}
                <span className="pager-of mono small">
                  {pageNo} / {pages}
                </span>
                {pageWindow(pageNo, pages).map((n, i) =>
                  n === null ? (
                    <span key={`gap-${i}`} className="pager-gap pager-num muted">
                      …
                    </span>
                  ) : (
                    <Link key={n} href={href(n)} className={`button pager-num${n === pageNo ? " current" : ""}`} aria-current={n === pageNo ? "page" : undefined}>
                      {n}
                    </Link>
                  ),
                )}
                {pageNo < pages ? (
                  <Link href={href(pageNo + 1)} className="button" aria-label="Próxima página">
                    ›
                  </Link>
                ) : (
                  <span className="button" aria-disabled="true">
                    ›
                  </span>
                )}
              </nav>
            )}
          </div>
        </div>
        </section>
      )}
      </div>
      </div>

      <FilterSheet id="erros-filtros" count={Object.values(filters).filter(Boolean).length} closeOnSubmit>
        {filterForm("cargas-filters")}
      </FilterSheet>
    </div>
  );
}
