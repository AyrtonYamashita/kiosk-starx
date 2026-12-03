import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { Num } from "@/components/Num";
import { ApiError, api, type OpsDetail } from "@/lib/api";
import { CODE_KIND, END_LABEL, endLabel, fmtClock, fmtDuration, fmtQty, fmtTime, SCREEN_LABEL } from "@/lib/opsFormat";
import { Elapsed, Eta, LiveDetail, SinceClock } from "./LiveDetail";
import { LoadBars } from "./LoadBars";
import { TodayList } from "./TodayList";
import { PageHeader } from "@/components/PageHeader";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, CircleCheck, CirclePlay, CircleX } from "lucide-react";
import { TriangleAlert } from "@/components/animate-ui/icons/triangle-alert";
import { dateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

type Row = { at: string; kind: string; codes: string[]; qty: number | null; delta: number; intervalSec: number | null; counted: boolean; error: string | null; shotId: string | null };

/**
 * Uma linha por bipagem (o "lidos" subiu), com o código lido nela, mais os códigos que não contaram (outra carga,
 * erro do SSW com a mensagem que apareceu, repetido sem mensagem), na hora em que apareceram. O código casa com a
 * bipagem pela contagem de lidos no momento da leitura. Os que não contaram não entram no total de lidos: é o próprio
 * SSW que não os contou.
 */
function scanRows(d: OpsDetail): Row[] {
  const lido = new Map<number, string[]>();
  for (const c of d.codes ?? []) {
    if (c.kind !== "lido" || c.readQty === null) continue;
    lido.set(c.readQty, [...(lido.get(c.readQty) ?? []), c.code]);
  }
  const rows: Row[] = d.scans.map((s) => {
    const codes: string[] = [];
    for (let q = s.qty - Math.max(1, s.delta) + 1; q <= s.qty; q++) codes.push(...(lido.get(q) ?? []));
    return { at: s.at, kind: "lido", codes, qty: s.qty, delta: s.delta, intervalSec: s.intervalSec, counted: true, error: null, shotId: null };
  });
  for (const c of d.codes ?? []) {
    if (c.kind === "lido") continue;
    rows.push({ at: c.at, kind: c.kind, codes: [c.code], qty: c.readQty, delta: 0, intervalSec: null, counted: false, error: c.error ?? null, shotId: c.shotId ?? null });
  }
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

export default async function OpsDetailPage({ params, searchParams }: { params: Promise<{ deviceId: string }>; searchParams: Promise<{ op?: string; h?: string; p?: string }> }) {
  const { deviceId } = await params;
  const { op: opId, h: histFilter, p: histPage } = await searchParams;
  let d: OpsDetail;
  try {
    d = await api<OpsDetail>(`/v1/admin/ops/devices/${encodeURIComponent(deviceId)}${opId ? `?op=${encodeURIComponent(opId)}` : ""}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  const op = d.operation;
  const open = !!op && !op.endedAt;
  const user = op?.user ?? d.card?.user ?? null;
  const pct = op && op.total.qty > 0 ? Math.min(100, (op.read.qty / op.total.qty) * 100) : 0;
  const rows = scanRows(d);
  const errorRows = rows.filter((r) => r.kind === "erro").length;

  const initials = (u: string) => u.replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase() || "?";
  const statusIcon = (o: { endedAt: string | null; endReason: string | null; readQty: number; totalQty: number }) =>
    !o.endedAt ? (
      <CirclePlay size={18} strokeWidth={1.75} className="state-ico info" aria-label="Em andamento" role="img" />
    ) : o.endReason === "concluded" && o.readQty >= o.totalQty ? (
      <CircleCheck size={18} strokeWidth={1.75} className="state-ico good" aria-label="Concluída" role="img" />
    ) : o.endReason === "concluded" || o.endReason === "signal_lost" || o.endReason === "left" ? (
      <TriangleAlert size={18} strokeWidth={1.75} className="state-ico warn" aria-label={END_LABEL[o.endReason ?? ""] ?? "Com divergência"} role="img" />
    ) : (
      <CircleX size={18} strokeWidth={1.75} className="state-ico bad" aria-label={END_LABEL[o.endReason ?? ""] ?? "Interrompida"} role="img" />
    );

  return (
    <div className="stack wide ops-detail">
      <PageHeader
        title={
          <span className="detail-title">
            <Link href="/cargas" className="back-btn" aria-label="Voltar para Cargas" transitionTypes={["nav-back"]}>
              <ArrowLeft size={20} strokeWidth={1.75} aria-hidden />
            </Link>
            {op ? op.fnLabel : (user ?? "Sem colaborador")}
          </span>
        }
        aside={
          op && (
            <>
              <span className="mono detail-plate">{op.realPlate || op.plate}</span>
              {open ? (
                <span className="badge blue">
                  <span className="dot" /> Em andamento
                </span>
              ) : (
                <span className={`badge ${op.endReason === "concluded" ? "ok" : "off"}`}>
                  <span className="dot" /> {endLabel(op.endReason, op.endDetail)} às {fmtTime(op.endedAt)}
                </span>
              )}
              {/* a referência não mostra o estado da conexão; fica só para leitores de tela */}
              <span className="sr-only">
                <LiveDetail deviceId={d.device.id} />
              </span>
            </>
          )
        }
        actions={
          open && (
            <Link href="/operations" className="button primary">
              Acompanhar ao vivo <ArrowRight size={18} strokeWidth={2} aria-hidden />
            </Link>
          )
        }
      />

      {/* celular: voltar + título e "placa · situação" (canvas "Mobile-carga-topo") */}
      <div className="detail-mhead">
        <Link href="/cargas" className="back-btn" aria-label="Voltar para Cargas" transitionTypes={["nav-back"]}>
          <ArrowLeft size={20} strokeWidth={1.75} aria-hidden />
        </Link>
        <span className="detail-mhead-text">
          <h1>{op ? op.fnLabel : (user ?? "Sem colaborador")}</h1>
          {op && (
            <span className="detail-mhead-sub">
              {op.realPlate || op.plate} · {open ? "Em andamento" : endLabel(op.endReason, op.endDetail)}
            </span>
          )}
        </span>
      </div>

      {!op ? (
        <div className="card muted">
          Nenhuma carga registrada neste coletor{d.card?.user ? ` — ${d.card.user} está ${SCREEN_LABEL[d.card.screen ?? ""] ?? "logado"}` : ""}.
        </div>
      ) : (
        <>
          <div className="carga-grid">
            {/* esquerda: colaborador, coletor e as cargas de hoje */}
            <section className="card carga-who">
              <div className="collab-who">
                <span className="avatar account-avatar" aria-hidden>
                  {initials(user ?? "?")}
                </span>
                <span className="carga-who-name">
                  <strong>{user ?? "Sem colaborador"}</strong>
                  <span className="muted small who-desk">Operou esta carga{op.branch ? ` · ${op.branch}` : ""}</span>
                  <span className="muted small who-mob">
                    {d.today.length} {d.today.length === 1 ? "carga" : "cargas"} hoje · início {fmtTime(op.startedAt)}
                  </span>
                </span>
                <Link href={`/devices/${d.device.id}`} className="dev-code who-mob" aria-label={`Abrir detalhes do coletor ${d.device.name}`}>
                  {d.device.name}
                </Link>
              </div>
              <dl className="kv device-kv">
                <dt>Coletor</dt>
                <dd>
                  <Link href={`/devices/${d.device.id}`} className="dev-code" aria-label={`Abrir detalhes do coletor ${d.device.name}`}>
                    {d.device.name}
                  </Link>
                </dd>
                <dt>Início</dt>
                <dd>{dateTime(op.startedAt).replace(", ", " · ")}</dd>
                <dt>Tela</dt>
                <dd>{SCREEN_LABEL[d.card?.screen ?? ""] ?? "—"}</dd>
              </dl>
              {d.today.length > 0 && (
                <nav className="carga-today" aria-label="Cargas de hoje neste coletor">
                  <div className="section-head">
                    <h2>Cargas de hoje</h2>
                    <span className="muted small">
                      {d.today.length} {d.today.length === 1 ? "carga" : "cargas"}
                    </span>
                  </div>
                  <TodayList activeId={op.id}>
                  {d.today.map((o) => {
                    const live = !o.endedAt;
                    const active = op.id === o.id;
                    return (
                      <Link
                        key={o.id}
                        href={live && d.card?.operation?.id === o.id ? `/operations/${d.device.id}` : `/operations/${d.device.id}?op=${o.id}`}
                        className={`carga-today-item${active ? " active" : ""}`}
                        aria-current={active ? "page" : undefined}
                        scroll={false}
                      >
                        {statusIcon(o)}
                        <span className="carga-today-name">
                          <span>{o.fnLabel}</span>
                          <span className="plate">{o.plate}</span>
                        </span>
                        <span className="qty">
                          {fmtQty(o.readQty)} / {fmtQty(o.totalQty)}
                        </span>
                      </Link>
                    );
                  })}
                  </TodayList>
                </nav>
              )}
            </section>

            {/* direita, em cima: total lido e faltante */}
            <section className="card carga-totals">
              <h2>Total lido e faltante</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>
                        <span className="sr-only">Medida</span>
                      </th>
                      <th style={{ textAlign: "right" }}>Total</th>
                      <th style={{ textAlign: "right" }}>Lidos</th>
                      <th style={{ textAlign: "right" }}>Faltam</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="sans">Volumes</td>
                      <td style={{ textAlign: "right" }}><Num value={op.total.qty} /></td>
                      <td style={{ textAlign: "right" }} className="good"><Num value={op.read.qty} /></td>
                      <td style={{ textAlign: "right" }} className={op.missing.qty ? "bad" : ""}><Num value={op.missing.qty} /></td>
                    </tr>
                    <tr>
                      <td className="sans">Peso</td>
                      <td style={{ textAlign: "right" }}><Num value={op.total.kg} decimals={0} suffix=" kg" /></td>
                      <td style={{ textAlign: "right" }} className="good"><Num value={op.read.kg} decimals={0} suffix=" kg" /></td>
                      <td style={{ textAlign: "right" }} className={op.missing.kg ? "bad" : ""}><Num value={op.missing.kg} decimals={0} suffix=" kg" /></td>
                    </tr>
                    <tr>
                      <td className="sans">Valor</td>
                      <td style={{ textAlign: "right" }}><Num value={op.total.value} decimals={2} prefix="R$ " /></td>
                      <td style={{ textAlign: "right" }} className="good"><Num value={op.read.value} decimals={2} prefix="R$ " /></td>
                      <td style={{ textAlign: "right" }} className={op.missing.value ? "bad" : ""}><Num value={op.missing.value} decimals={2} prefix="R$ " /></td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="carga-progress">
                <div className="ops-bar" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="volumes lidos">
                  <span style={{ width: `${pct}%` }} />
                </div>
                <span className="muted small">{Math.round(pct)}% lido</span>
              </div>
            </section>

            {/* direita, embaixo: tempos */}
            <section className="card carga-times" aria-label="Tempos">
              <div>
                <span className="section-label">Tempo de carga</span>
                <strong>
                  {open ? <Elapsed since={op.startedAt} serverTime={d.serverTime} /> : fmtDuration((new Date(op.endedAt!).getTime() - new Date(op.startedAt).getTime()) / 1000)}
                </strong>
                <span className="muted small">desde {fmtTime(op.startedAt)}</span>
              </div>
              <div>
                <span className="section-label">Ritmo</span>
                <strong>{op.avgSecPerVolume ? <Num value={Math.max(1, Math.round(op.avgSecPerVolume))} suffix=" s/vol" /> : "—"}</strong>
                <span className="muted small">
                  <Num value={op.scans} /> bipagens
                </span>
              </div>
              <div>
                <span className="section-label">Término estimado</span>
                <strong>{!open ? fmtTime(op.endedAt) : op.missing.qty === 0 ? "completa" : op.etaAt ? fmtTime(op.etaAt) : "—"}</strong>
                <span className="muted small">
                  {open && op.missing.qty > 0 && op.etaAt ? <Eta etaAt={op.etaAt} serverTime={d.serverTime} /> : open && op.missing.qty > 0 ? "aguardando bipagens" : " "}
                </span>
              </div>
              <div>
                <span className="section-label">Última bipagem</span>
                <strong>{op.lastScanAt ? <SinceClock iso={op.lastScanAt} serverTime={d.serverTime} /> : "—"}</strong>
                <span className="muted small">
                  volume <Num value={op.read.qty} /> de <Num value={op.total.qty} />
                </span>
              </div>
              <div>
                <span className="section-label">Tempo de operação</span>
                <strong>
                  {d.functionTimeTodaySec === null ? "—" : open ? <Elapsed since={new Date(d.serverTime).toISOString()} serverTime={d.serverTime} extraSec={d.functionTimeTodaySec} /> : fmtDuration(d.functionTimeTodaySec)}
                </strong>
                <span className="muted small">na função hoje</span>
              </div>
            </section>
          </div>

          {(d.scans.length > 0 || (d.codes ?? []).some((c) => c.kind === "erro")) && (
            <section className="card stack">
              <div className="section-head">
                <h2>Operação ao longo do tempo</h2>
                <span className="load-bars-legend small">
                  <span>
                    <i className="sw ok" /> Lidos
                  </span>
                  <span>
                    <i className="sw err" /> Erros
                  </span>
                </span>
              </div>
              <div className="lb-desk">
                <LoadBars
                  user={user}
                  scans={d.scans}
                  errors={(d.codes ?? []).filter((c) => c.kind === "erro").map((c) => ({ at: c.at, error: c.error ?? null }))}
                  total={op.total.qty}
                  startedAt={op.startedAt}
                  endAt={op.endedAt ? new Date(op.endedAt).getTime() : d.serverTime}
                />
              </div>
              <div className="lb-mob">
                <LoadBars
                  compact
                  user={user}
                  scans={d.scans}
                  errors={(d.codes ?? []).filter((c) => c.kind === "erro").map((c) => ({ at: c.at, error: c.error ?? null }))}
                  total={op.total.qty}
                  startedAt={op.startedAt}
                  endAt={op.endedAt ? new Date(op.endedAt).getTime() : d.serverTime}
                />
              </div>
            </section>
          )}

          {(() => {
            // histórico (canvas "Carga-detalhe"): título fora do card, chips Todas/Lidos/Erros e 10 por página
            const PER = 10;
            const lidos = rows.filter((r) => r.kind === "lido").length;
            const hf = histFilter === "lidos" || histFilter === "erros" ? histFilter : "todas";
            const list = hf === "lidos" ? rows.filter((r) => r.kind === "lido") : hf === "erros" ? rows.filter((r) => r.kind === "erro") : rows;
            const pages = Math.max(1, Math.ceil(list.length / PER));
            const pg = Math.min(pages, Math.max(1, Number(histPage) || 1));
            const shown = list.slice((pg - 1) * PER, pg * PER);
            const href = (h: string, n = 1) => `/operations/${d.device.id}?${new URLSearchParams({ op: op.id, ...(h !== "todas" ? { h } : {}), ...(n > 1 ? { p: String(n) } : {}) })}`;
            const chip = (key: string, label: string, n: number) => (
              <Link key={key} href={href(key)} scroll={false} className={`chip${hf === key ? " on" : ""}`} aria-current={hf === key ? "true" : undefined}>
                {label} <span className="chip-n">{n}</span>
              </Link>
            );
            return (
              <>
                <div className="hist-head">
                  <h2>Histórico de bipagens</h2>
                  <nav className="chips chips-desktop" aria-label="Filtrar bipagens">
                    {chip("todas", "Todas", rows.length)}
                    {chip("lidos", "Lidos", lidos)}
                    {chip("erros", "Erros", errorRows)}
                  </nav>
                </div>
                <section className="card list-card hist-card">
                  {/* celular: título, contagem e chips dentro do card, e a lista no lugar da tabela (canvas "Mobile-carga-historico") */}
                  <div className="hist-m">
                    <div className="hist-m-head">
                      <h2>Histórico de bipagens</h2>
                      <span>{rows.length}</span>
                    </div>
                    <nav className="hist-m-chips" aria-label="Filtrar bipagens">
                      {chip("todas", "Todas", rows.length)}
                      {chip("lidos", "Lidos", lidos)}
                      {chip("erros", "Erros", errorRows)}
                    </nav>
                    <ul className="hist-m-list">
                      {shown.map((r, i) => {
                        const [, label] = CODE_KIND[r.kind] ?? ["off", r.kind];
                        const interval = r.intervalSec === null ? "—" : r.intervalSec >= 60 ? `+${fmtDuration(r.intervalSec)}` : `+${Math.round(r.intervalSec)} s`;
                        return (
                          <li key={`m-${r.at}-${i}`}>
                            {r.kind === "lido" ? (
                              <CircleCheck size={20} strokeWidth={1.75} className="state-ico good" role="img" aria-label={label} />
                            ) : r.kind === "erro" ? (
                              <CircleX size={20} strokeWidth={1.75} className="state-ico bad" role="img" aria-label={label} />
                            ) : (
                              <TriangleAlert size={20} strokeWidth={1.75} className="state-ico warn" aria-label={label} />
                            )}
                            <span className="hist-m-main">
                              <span className="code">{r.codes.length ? r.codes.join(", ") : "—"}</span>
                              <span className={`msg${r.error ? " err" : ""}`}>{r.error ?? `${label.charAt(0).toUpperCase()}${label.slice(1)} sem mensagem`}</span>
                            </span>
                            <span className="hist-m-side">
                              <span className="time">{fmtClock(r.at)}</span>
                              <span className="pos">
                                {r.qty === null ? "—" : `${fmtQty(r.qty)} / ${fmtQty(op.total.qty)}`} · {interval}
                              </span>
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                  {shown.length === 0 ? (
                    <span className="muted small hist-empty">Nenhuma bipagem {hf === "todas" ? "ainda" : "neste filtro"}.</span>
                  ) : (
                    <table className="gt hist-gt" style={{ "--cols": "84px minmax(110px, 160px) 76px minmax(0, 1fr) 112px 84px", "--gap": "16px", "--row": "49px" } as React.CSSProperties}>
                      <thead>
                        <tr>
                          <th>Hora</th>
                          <th>Código</th>
                          <th className="c">Resultado</th>
                          <th>Mensagem do SSW</th>
                          <th className="r">Posição</th>
                          <th className="r">Intervalo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {shown.map((r, i) => {
                          const [, label] = CODE_KIND[r.kind] ?? ["off", r.kind];
                          return (
                            <tr key={`${r.at}-${i}`}>
                              <td className="mono13 num">{fmtClock(r.at)}</td>
                              <td className="mono13">
                                {r.codes.length
                                  ? r.codes.map((c, k) => (
                                      <span key={c}>
                                        {k > 0 && ", "}
                                        <Link href={`/operations/codigo?code=${encodeURIComponent(c)}`} className="code-link">
                                          {c}
                                        </Link>
                                      </span>
                                    ))
                                  : "—"}
                              </td>
                              <td className="c">
                                {r.kind === "lido" ? (
                                  <CircleCheck size={20} strokeWidth={1.75} className="state-ico good" role="img" aria-label={label} />
                                ) : r.kind === "erro" ? (
                                  <CircleX size={20} strokeWidth={1.75} className="state-ico bad" role="img" aria-label={label} />
                                ) : (
                                  <TriangleAlert size={20} strokeWidth={1.75} className="state-ico warn" aria-label={label} />
                                )}
                              </td>
                              <td className={r.error ? "soft" : "faint"} title={r.error ?? undefined}>
                                {r.error ?? "—"}
                                {r.shotId && (
                                  <a href={`/scan-shots/${r.shotId}`} target="_blank" rel="noopener" className="shot-link small">
                                    ver print
                                  </a>
                                )}
                              </td>
                              <td className={`r num ${r.qty === null ? "faint" : "soft"}`}>
                                {r.qty === null ? "—" : `${fmtQty(r.qty)} / ${fmtQty(op.total.qty)}`}
                                {r.delta > 1 && <span className="muted"> (+{r.delta})</span>}
                              </td>
                              <td className={`r num soft${r.intervalSec !== null && r.intervalSec >= 60 ? " warn-text" : ""}`}>
                                {r.intervalSec === null ? "—" : r.intervalSec >= 60 ? `+${fmtDuration(r.intervalSec)}` : `+${Math.round(r.intervalSec)} s`}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                  <div className="gt-foot gt-pager">
                    <span>
                      {list.length === 0 ? "0" : `${(pg - 1) * PER + 1} a ${(pg - 1) * PER + shown.length}`} de {list.length} {list.length === 1 ? "bipagem" : "bipagens"}
                    </span>
                    <nav className="pager" aria-label="Páginas">
                      {pg > 1 ? (
                        <Link href={href(hf, pg - 1)} scroll={false} className="button" aria-label="Página anterior">
                          <ChevronLeft size={18} strokeWidth={1.75} aria-hidden />
                        </Link>
                      ) : (
                        <span className="button" aria-disabled="true">
                          <ChevronLeft size={18} strokeWidth={1.75} aria-hidden />
                        </span>
                      )}
                      <span className="pager-label">
                        Página {pg} de {pages}
                      </span>
                      {pg < pages ? (
                        <Link href={href(hf, pg + 1)} scroll={false} className="button" aria-label="Próxima página">
                          <ChevronRight size={18} strokeWidth={1.75} aria-hidden />
                        </Link>
                      ) : (
                        <span className="button" aria-disabled="true">
                          <ChevronRight size={18} strokeWidth={1.75} aria-hidden />
                        </span>
                      )}
                    </nav>
                  </div>
                </section>
              </>
            );
          })()}
        </>
      )}
    </div>
  );
}
