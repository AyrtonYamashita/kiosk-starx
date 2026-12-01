import Link from "next/link";
import { notFound } from "next/navigation";
import { Num } from "@/components/Num";
import { ApiError, api, type OpsDetail } from "@/lib/api";
import { CODE_KIND, END_LABEL, endLabel, fmtClock, fmtDuration, fmtQty, fmtTime, localDay, SCREEN_LABEL } from "@/lib/opsFormat";
import { Elapsed, Eta, LiveDetail, SinceClock } from "./LiveDetail";
import { LoadBars } from "./LoadBars";
import { PageHeader } from "@/components/PageHeader";
import { ArrowLeft, ArrowRight, CircleCheck, CirclePlay, CircleX } from "lucide-react";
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

export default async function OpsDetailPage({ params, searchParams }: { params: Promise<{ deviceId: string }>; searchParams: Promise<{ op?: string }> }) {
  const { deviceId } = await params;
  const { op: opId } = await searchParams;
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
              <LiveDetail deviceId={d.device.id} />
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
                  <span className="muted small">Operou esta carga{op.branch ? ` · ${op.branch}` : ""}</span>
                </span>
              </div>
              <dl className="kv device-kv">
                <dt>Coletor</dt>
                <dd>
                  <Link href={`/devices/${d.device.id}`} className="mono">
                    {d.device.name}
                  </Link>
                </dd>
                <dt>Início</dt>
                <dd>{dateTime(op.startedAt)}</dd>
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
                          <span className="mono small muted">{o.plate}</span>
                        </span>
                        <span className="mono small">
                          {fmtQty(o.readQty)} / {fmtQty(o.totalQty)}
                        </span>
                      </Link>
                    );
                  })}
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
                  <tbody className="mono">
                    <tr>
                      <td className="sans">Volumes</td>
                      <td style={{ textAlign: "right" }}><Num value={op.total.qty} /></td>
                      <td style={{ textAlign: "right" }} className="good"><Num value={op.read.qty} /></td>
                      <td style={{ textAlign: "right" }} className={op.missing.qty ? "bad" : ""}><Num value={op.missing.qty} /></td>
                    </tr>
                    <tr>
                      <td className="sans">Peso</td>
                      <td style={{ textAlign: "right" }}><Num value={op.total.kg} decimals={1} suffix=" kg" /></td>
                      <td style={{ textAlign: "right" }} className="good"><Num value={op.read.kg} decimals={1} suffix=" kg" /></td>
                      <td style={{ textAlign: "right" }} className={op.missing.kg ? "bad" : ""}><Num value={op.missing.kg} decimals={1} suffix=" kg" /></td>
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
                <strong>{op.avgSecPerVolume ? <Num value={Math.round(3600 / op.avgSecPerVolume)} suffix=" vol/h" /> : "—"}</strong>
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
              <LoadBars
                user={user}
                scans={d.scans}
                errors={(d.codes ?? []).filter((c) => c.kind === "erro").map((c) => c.at)}
                startedAt={op.startedAt}
                endAt={op.endedAt ? new Date(op.endedAt).getTime() : d.serverTime}
              />
            </section>
          )}

          <section className="card stack">
            <div className="section-head">
              <h2>
                Histórico de bipagens (<Num value={rows.filter((r) => r.counted).length} />)
              </h2>
              {errorRows > 0 && (
                <Link
                  href={`/operations/erros?${new URLSearchParams({ device: d.device.id, plate: op.plate, from: localDay(op.startedAt), to: localDay(op.endedAt ?? new Date(d.serverTime).toISOString()) })}`}
                  className="badge danger"
                >
                  <span className="dot" /> {errorRows} {errorRows === 1 ? "erro" : "erros"} do SSW
                </Link>
              )}
            </div>
            {rows.length === 0 ? (
              <span className="muted small">Nenhuma bipagem ainda.</span>
            ) : (
              <div className="table-wrap ops-scan-table">
                <table>
                  <thead>
                    <tr>
                      <th>Hora</th>
                      <th>Código</th>
                      <th>Resultado</th>
                      {errorRows > 0 && <th>Mensagem do SSW</th>}
                      <th style={{ textAlign: "right" }}>Posição</th>
                      <th style={{ textAlign: "right" }}>Intervalo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => {
                      const [, label] = CODE_KIND[r.kind] ?? ["off", r.kind];
                      return (
                        <tr key={`${r.at}-${i}`}>
                          <td className="mono">{fmtClock(r.at)}</td>
                          <td className="mono">
                            {r.codes.length ? (
                              r.codes.map((c, k) => (
                                <span key={c}>
                                  {k > 0 && ", "}
                                  <Link href={`/operations/codigo?code=${encodeURIComponent(c)}`}>{c}</Link>
                                </span>
                              ))
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                          <td>
                            {r.kind === "lido" ? (
                              <span className="state good">
                                <CircleCheck size={16} strokeWidth={2} aria-hidden /> {label}
                              </span>
                            ) : r.kind === "erro" ? (
                              <span className="state bad">
                                <CircleX size={16} strokeWidth={2} aria-hidden /> {label}
                              </span>
                            ) : (
                              <span className="state warn">
                                <TriangleAlert size={16} strokeWidth={2} /> {label}
                              </span>
                            )}
                          </td>
                          {errorRows > 0 && (
                            <td className="small">
                              {r.error ?? ""}
                              {r.shotId && (
                                <a href={`/scan-shots/${r.shotId}`} target="_blank" rel="noopener" className="shot-link small">
                                  ver print
                                </a>
                              )}
                            </td>
                          )}
                          <td className="mono" style={{ textAlign: "right" }}>
                            {r.qty === null ? "—" : fmtQty(r.qty)}
                            {r.delta > 1 && <span className="muted"> (+{r.delta})</span>}
                          </td>
                          <td className={`mono${r.intervalSec !== null && r.intervalSec >= 60 ? " warn-text" : ""}`} style={{ textAlign: "right" }}>
                            {r.intervalSec === null ? "—" : r.intervalSec >= 60 ? fmtDuration(r.intervalSec) : `${r.intervalSec.toLocaleString("pt-BR")} s`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
