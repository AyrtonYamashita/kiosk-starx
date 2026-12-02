import "./reports.css";
import { ArrowDownRight, ArrowUpRight, Minus, ShieldCheck, Timer, Trophy, Zap } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { AutoSubmitSelect } from "@/components/AutoSubmitSelect";
import { api, type Me, type OpsReport, type ReportCollaborator, type ReportSummary } from "@/lib/api";
import { fHour, fInt, fMin, fOne, fPct, fSec, initials } from "./fmt";
import { CollabTable } from "./CollabTable";
import { ExportButton } from "./ExportButton";
import { ShiftsEditor } from "./ShiftsEditor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Relatórios · Starx Kiosk" };

const PERIODS = [7, 30, 90] as const;

/* ------------------------------------------------------------------ resumo */

type Tone = "good" | "bad" | "flat";
/**
 * Variação contra o período anterior. `better` diz para que lado é melhora: em tempo e cargas com erro, cair é bom
 * (seta para baixo, verde). Sempre com ícone e texto, nunca só cor.
 */
function Delta({ diff, label, better, days }: { diff: number | null; label: string; better: "up" | "down"; days: number }) {
  if (diff == null) return <span className="rp-vs" title={`sem cargas nos ${days} dias anteriores`}>sem período anterior</span>;
  const flat = Math.abs(diff) < 0.05;
  const tone: Tone = flat ? "flat" : (diff > 0) === (better === "up") ? "good" : "bad";
  const Icon = flat ? Minus : diff > 0 ? ArrowUpRight : ArrowDownRight;
  const word = flat ? "estável" : tone === "good" ? "melhorou" : "piorou";
  return (
    <span className="rp-delta-row">
      <span className={`rp-delta ${tone}`}>
        <Icon size={14} strokeWidth={2} aria-hidden />
        {flat ? "estável" : label}
        <span className="sr-only">
          {" "}
          ({word}, {diff > 0 ? "subiu" : "caiu"})
        </span>
      </span>
      <span className="rp-vs">vs. {days} dias antes</span>
    </span>
  );
}

function Kpi({ title, value, unit, delta }: { title: string; value: string; unit?: string; delta: React.ReactNode }) {
  return (
    <section className="rp-card rp-kpi">
      <span className="rp-kpi-title">{title}</span>
      <span className="rp-kpi-value">
        <span className="rp-big">{value}</span>
        {unit && <span className="rp-unit">{unit}</span>}
      </span>
      {delta}
    </section>
  );
}

const relPct = (cur: number, prev: number) => (prev > 0 ? ((cur - prev) / prev) * 100 : null);

function Summary({ cur, prev, days }: { cur: ReportSummary; prev: ReportSummary; days: number }) {
  const hasPrev = prev.started > 0;
  const pctLabel = (v: number | null) => (v == null ? "" : `${fOne(Math.abs(v))}%`);
  const ppLabel = (v: number | null) => (v == null ? "" : `${fOne(Math.abs(v))} p.p.`);
  const dConcluded = hasPrev ? relPct(cur.concluded, prev.concluded) : null;
  const dVolumes = hasPrev ? relPct(cur.volumes, prev.volumes) : null;
  const dTime = hasPrev && cur.avgLoadSec != null && prev.avgLoadSec != null ? (cur.avgLoadSec - prev.avgLoadSec) / 60 : null;
  const dErr = hasPrev && cur.errorLoadsPct != null && prev.errorLoadsPct != null ? cur.errorLoadsPct - prev.errorLoadsPct : null;
  const dOk = hasPrev && cur.okScansPct != null && prev.okScansPct != null ? cur.okScansPct - prev.okScansPct : null;
  return (
    <div className="rp-kpis">
      <Kpi title="Cargas concluídas" value={fInt(cur.concluded)} delta={<Delta diff={dConcluded} label={pctLabel(dConcluded)} better="up" days={days} />} />
      <Kpi title="Volumes bipados" value={fInt(cur.volumes)} delta={<Delta diff={dVolumes} label={pctLabel(dVolumes)} better="up" days={days} />} />
      <Kpi
        title="Tempo médio por carga"
        value={fMin(cur.avgLoadSec)}
        unit="min"
        delta={<Delta diff={dTime} label={dTime == null ? "" : `${fInt(Math.abs(dTime))} min`} better="down" days={days} />}
      />
      <Kpi title="Cargas com erro" value={fPct(cur.errorLoadsPct)} unit="%" delta={<Delta diff={dErr} label={ppLabel(dErr)} better="down" days={days} />} />
      <Kpi title="Bipagens sem erro" value={fPct(cur.okScansPct)} unit="%" delta={<Delta diff={dOk} label={ppLabel(dOk)} better="up" days={days} />} />
    </div>
  );
}

/* ------------------------------------------------------------------ destaques */

function Highlight({
  icon: Icon,
  title,
  who,
  value,
  unit,
  note,
  empty,
}: {
  icon: typeof Zap;
  title: string;
  who: ReportCollaborator | null;
  value: string;
  unit: string;
  note: string;
  empty: string;
}) {
  return (
    <section className="rp-card rp-hl">
      <div className="rp-hl-head">
        <span className="rp-hl-icon" aria-hidden>
          <Icon size={20} strokeWidth={1.75} />
        </span>
        <span className="rp-hl-title">{title}</span>
      </div>
      {who ? (
        <>
          <div className="rp-who">
            <span className="rp-avatar" aria-hidden>
              {initials(who.user)}
            </span>
            <span className="rp-who-name">{who.user}</span>
          </div>
          <div className="rp-hl-num">
            <span className="rp-kpi-value">
              <span className="rp-mid">{value}</span>
              <span className="rp-unit">{unit}</span>
            </span>
            <span className="rp-note">{note}</span>
          </div>
        </>
      ) : (
        <span className="rp-note">{empty}</span>
      )}
    </section>
  );
}

function Highlights({ r }: { r: OpsReport }) {
  const { mostActive, mostEfficient, fastest, fewestErrors, rules } = r.highlights;
  const t = r.team;
  const above = mostActive && t.operationsPerCollaborator ? ((mostActive.operations - t.operationsPerCollaborator) / t.operationsPerCollaborator) * 100 : null;
  return (
    <div className="rp-hls">
      <Highlight
        icon={Zap}
        title="Mais ativo"
        who={mostActive}
        value={fInt(mostActive?.operations ?? 0)}
        unit="cargas"
        note={
          above == null || t.operationsPerCollaborator == null
            ? ""
            : `${fInt(Math.abs(above))}% ${above >= 0 ? "acima" : "abaixo"} da média da equipe (${fInt(t.operationsPerCollaborator)})`
        }
        empty="Nenhuma carga no período."
      />
      <Highlight
        icon={Trophy}
        title="Mais eficiente"
        who={mostEfficient}
        value={fInt(mostEfficient?.volumesPerHour ?? 0)}
        unit="volumes por hora"
        note={`com ${fPct(mostEfficient?.errorPct ?? null)}% de erros, média da equipe ${fPct(t.errorPct)}%`}
        empty={`Ninguém com ${rules.efficientMinLoads} cargas ou mais no período.`}
      />
      <Highlight
        icon={Timer}
        title="Mais rápido"
        who={fastest}
        value={fSec(fastest?.avgIntervalSec ?? null)}
        unit="s entre bipagens"
        note={`média da equipe ${fSec(t.avgIntervalSec)} s`}
        empty={`Ninguém com ${rules.fastestMinVolumes} volumes ou mais no período.`}
      />
      <Highlight
        icon={ShieldCheck}
        title="Menos erros"
        who={fewestErrors}
        value={fPct(fewestErrors?.errorPct ?? null)}
        unit="% das bipagens"
        note={`média da equipe ${fPct(t.errorPct)}% (mín. ${rules.fewestErrorsMinLoads ?? 50} cargas)`}
        empty="Ninguém com 10 cargas ou mais no período."
      />
    </div>
  );
}

/* ------------------------------------------------------------------ peças dos gráficos */

function SecHead({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="rp-sec">
      <h2>{title}</h2>
      <span>{sub}</span>
    </div>
  );
}

function CardHead({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="rp-card-head">
      <h3>{title}</h3>
      <span>{sub}</span>
    </div>
  );
}

/** Lista com barra fina (8 px) na cor de magnitude, valor e percentual escritos ao lado. */
function BarList({ rows, label }: { rows: { key: string; label: React.ReactNode; value: number; pct: number | null; tip: string }[]; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="rp-bars" aria-label={label}>
      {rows.map((r) => (
        <li key={r.key} className="rp-tip" data-tip={r.tip} tabIndex={0}>
          <span className="rp-bar-row">
            <span className="rp-bar-label">{r.label}</span>
            <span className="rp-bar-nums">
              <span>{fInt(r.value)}</span>
              <span className="rp-bar-pct">{r.pct == null ? "—" : `${fOne(r.pct)}%`}</span>
            </span>
          </span>
          <span className="rp-track" aria-hidden>
            <span style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Linha semanal (300 × 96, como na referência): % de cargas com erro por semana. */
function WeeklyLine({ weeks }: { weeks: OpsReport["errors"]["weekly"] }) {
  const pts = weeks.map((w) => ({ label: dm(w.week), v: w.started ? (w.withErrors / w.started) * 100 : 0, w }));
  if (!pts.length) return <span className="rp-note">Sem cargas no período.</span>;
  const max = Math.max(...pts.map((p) => p.v));
  const min = Math.min(...pts.map((p) => p.v));
  const x = (i: number) => (pts.length === 1 ? 150 : 14 + (i * 272) / (pts.length - 1));
  // como na referência: menos erro fica mais alto (melhora sobe), na faixa de 22 a 62; semanas iguais ficam no meio
  const y = (v: number) => (max - min < 0.05 ? 42 : 22 + ((v - min) / (max - min)) * 40);
  const first = pts[0];
  const last = pts[pts.length - 1];
  return (
    <svg
      role="img"
      aria-label={`Cargas com erro por semana: ${pts.length > 1 ? `de ${fOne(first.v)}% para ${fOne(last.v)}%` : `${fOne(last.v)}%`}`}
      viewBox="0 0 300 96"
      width="100%"
      height="96"
      className="rp-week"
    >
      <line x1="0" x2="300" y1="78" y2="78" className="rp-axis" />
      {pts.length > 1 && <path d={pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(" ")} className="rp-line" />}
      {pts.map((p, i) => (
        <circle key={p.label} cx={x(i)} cy={y(p.v)} r="4.5" className="rp-dot">
          <title>{`Semana de ${p.label}: ${fOne(p.v)}% (${fInt(p.w.withErrors)} de ${fInt(p.w.started)} cargas)`}</title>
        </circle>
      ))}
      {pts.length > 1 && (
        <text x={x(0)} y={y(first.v) - 9} textAnchor="middle" className="rp-t-mid">
          {fOne(first.v)}%
        </text>
      )}
      <text x={x(pts.length - 1)} y={y(last.v) - 9} textAnchor={pts.length > 1 ? "end" : "middle"} className="rp-t-strong">
        {fOne(last.v)}%
      </text>
      {pts.map((p, i) => (
        <text key={p.label} x={x(i)} y="92" textAnchor="middle" className="rp-t-soft">
          {p.label}
        </text>
      ))}
    </svg>
  );
}

function ErrorLoads({ r }: { r: OpsReport }) {
  const c = r.summary.current;
  const pct = c.errorLoadsPct ?? 0;
  return (
    <section className="rp-card rp-pad">
      <CardHead title="Cargas bipadas com erro" sub="Quanto da operação passa por erro na tela do coletor" />
      <div className="rp-hero">
        {/* número exato sem ",0" (100%, 0%): cabe na linha com o texto, como na referência */}
        <span className="rp-huge">{c.errorLoadsPct != null && Math.abs(c.errorLoadsPct - Math.round(c.errorLoadsPct)) < 0.05 ? fInt(c.errorLoadsPct) : fPct(c.errorLoadsPct)}%</span>
        <span>das cargas tiveram ao menos 1 erro exibido no coletor</span>
      </div>
      <div className="rp-seg rp-tip" data-tip={`${fInt(c.withErrors)} de ${fInt(c.started)} cargas com erro`} aria-hidden>
        {/* só as partes com valor: a ponta de fora de cada uma é arredondada (100% de erro = barra inteira vermelha) */}
        {c.started === 0 ? <span className="empty" style={{ flex: 1 }} /> : null}
        {c.started > 0 && pct < 100 && <span className="ok" style={{ flex: 100 - pct }} />}
        {c.started > 0 && pct > 0 && <span className="bad" style={{ flex: pct }} />}
      </div>
      <div className="rp-legend">
        <span>
          <i className="sw ok" />
          Sem erro <span className="soft">{fPct(c.errorLoadsPct == null ? null : 100 - pct)}%</span>
        </span>
        <span>
          <i className="sw bad" />
          Com erro <span className="soft">{fPct(c.errorLoadsPct)}%</span>
        </span>
      </div>
      <div className="rp-weekly">
        <span className="rp-strong">Por semana</span>
        <WeeklyLine weeks={r.errors.weekly} />
      </div>
      <span className="rp-foot">Cargas com ao menos um erro de bipagem exibido no coletor, dividido pelas cargas iniciadas ({fInt(c.started)}).</span>
    </section>
  );
}

/** Tempo médio por turno: 3 barras (72 px) e linha tracejada na média geral. */
function Shifts({ r, admin }: { r: OpsReport; admin: boolean }) {
  const avg = r.summary.current.avgLoadSec;
  const max = Math.max(1, ...r.shifts.map((s) => s.avgLoadSec ?? 0), avg ?? 0);
  const h = (sec: number) => Math.round((sec / max) * 130);
  return (
    <section className="rp-card rp-pad">
      <CardHead title="Tempo médio de operação por turno" sub="Quanto cada turno leva para fechar uma carga" />
      <div className="rp-shifts" role="img" aria-label={`Tempo médio por turno: ${r.shifts.map((s) => `${s.name} ${fMin(s.avgLoadSec)} min`).join(", ")}; média geral ${fMin(avg)} min`}>
        <div className="rp-shift-bars">
          {avg != null && <div className="rp-avg-line" style={{ bottom: h(avg) }} aria-hidden />}
          {r.shifts.map((s) => (
            <div key={s.name} className="rp-shift rp-tip" data-tip={`${s.name}: ${fMin(s.avgLoadSec)} min em ${fInt(s.loads)} cargas`}>
              <span className="rp-shift-val">{s.avgLoadSec == null ? "—" : `${fMin(s.avgLoadSec)} min`}</span>
              <div className="rp-shift-bar" style={{ height: s.avgLoadSec == null ? 0 : Math.max(4, h(s.avgLoadSec)) }} />
            </div>
          ))}
        </div>
        <div className="rp-shift-labels">
          {r.shifts.map((s) => (
            <div key={s.name}>
              <span className="rp-strong">{s.name}</span>
              <span className="soft">
                {fHour(s.start)} às {fHour(s.end)}
              </span>
              <span className="mid">{fInt(s.loads)} cargas</span>
            </div>
          ))}
        </div>
      </div>
      <span className="rp-avg-legend">
        <span className="dash" aria-hidden />
        Média geral: {fMin(avg)} min por carga
      </span>
      <span className="rp-foot rp-foot-row">
        Do início ao fim da carga, pelo horário em que ela começou.
        {admin && <ShiftsEditor shifts={r.shifts.map((s) => ({ name: s.name, start: s.start }))} />}
      </span>
    </section>
  );
}

const DAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

/** Mapa de calor dia × hora em 5 tons do azul; só as horas com movimento (no mínimo 06h às 22h). */
function Heatmap({ grid }: { grid: number[][] }) {
  const active = Array.from({ length: 24 }, (_, h) => grid.some((row) => row[h] > 0));
  let lo = active.indexOf(true);
  let hi = active.lastIndexOf(true);
  if (lo < 0) [lo, hi] = [6, 22];
  lo = Math.min(lo, 6);
  hi = Math.max(hi, 22);
  const hours = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const max = Math.max(1, ...grid.flat());
  const level = (v: number) => (v <= 0 ? 0 : Math.min(4, Math.ceil((v / max) * 4)));
  return (
    <div className="rp-heat" style={{ "--cols": hours.length } as React.CSSProperties} role="img" aria-label="Volumes bipados por dia da semana e hora">
      <div className="rp-heat-row rp-heat-top" aria-hidden>
        <span />
        {hours.map((h) => (
          <span key={h} className="rp-heat-h">
            {(h - lo) % 3 === 0 ? h : ""}
          </span>
        ))}
      </div>
      {grid.map((row, d) => (
        <div key={d} className="rp-heat-row">
          <span className="rp-heat-d">{DAYS[d]}</span>
          {hours.map((h) => (
            <span key={h} className={`rp-cell l${level(row[h])} rp-tip`} data-tip={`${DAYS[d]}, ${h}h: ${fInt(row[h])} volumes`} />
          ))}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ página */

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ days?: string; unit?: string }> }) {
  const sp = await searchParams;
  const days = PERIODS.includes(Number(sp.days) as 7) ? Number(sp.days) : 30;
  const unit = (sp.unit ?? "").trim().slice(0, 80);
  const [r, me] = await Promise.all([
    api<OpsReport>(`/v1/admin/ops/reports?${new URLSearchParams({ days: String(days), ...(unit ? { branch: unit } : {}) })}`),
    api<Me>("/v1/admin/me"),
  ]);
  const cur = r.summary.current;
  const fmtDay = new Intl.DateTimeFormat("pt-BR", { timeZone: r.period.timeZone, day: "2-digit", month: "2-digit" });
  const fmtYear = new Intl.DateTimeFormat("pt-BR", { timeZone: r.period.timeZone, year: "numeric" });
  const range = `${fmtDay.format(new Date(r.period.from))} a ${fmtDay.format(new Date(r.period.to))} de ${fmtYear.format(new Date(r.period.to))}`;
  const outdated = r.devices.filter((d) => d.outdated).length;

  const filters = (
    <form method="get" className="rp-filters">
      <AutoSubmitSelect name="days" defaultValue={String(days)} aria-label="Período">
        {PERIODS.map((d) => (
          <option key={d} value={d}>
            Últimos {d} dias
          </option>
        ))}
      </AutoSubmitSelect>
      <AutoSubmitSelect name="unit" defaultValue={unit} aria-label="Unidade">
        <option value="">Todas as unidades</option>
        {r.branches.map((b) => (
          <option key={b} value={b}>
            {b}
          </option>
        ))}
      </AutoSubmitSelect>
      <ExportButton report={r} range={range} />
    </form>
  );

  return (
    <div className="reports">
      <PageHeader title="Relatórios" aside={<span className="rp-range">{range}</span>} actions={filters} mobilePlain />

      {cur.started === 0 && <div className="alert">Nenhuma carga {unit ? `na unidade ${unit} ` : ""}nos últimos {days} dias.</div>}

      <SecHead title="Resumo do período" sub={`Comparado aos ${days} dias anteriores`} />
      <Summary cur={cur} prev={r.summary.previous} days={days} />

      <SecHead title="Colaboradores" sub="Quem mais se destaca no período" />
      <Highlights r={r} />

      <SecHead title="Erros" sub="O que mais erra e onde" />
      <div className="rp-grid rp-g-errors">
        <section className="rp-card rp-pad">
          <CardHead title="Erros mais comuns" sub="Do que mais se repete nos coletores" />
          {r.errors.top.length ? (
            <BarList
              label="Erros mais comuns"
              rows={r.errors.top.map((e) => ({
                key: e.key ?? e.message,
                label: e.message,
                value: e.count,
                pct: r.errors.total ? (e.count / r.errors.total) * 100 : null,
                tip: `${e.message}: ${fInt(e.count)} erros`,
              }))}
            />
          ) : (
            <span className="rp-note">Nenhum erro de bipagem no período.</span>
          )}
          <span className="rp-foot">Mensagens do SSW, {fInt(r.errors.total)} erros no período. À direita, a parte de cada erro no total.</span>
        </section>
        <ErrorLoads r={r} />
      </div>

      <div className="rp-grid rp-g-two">
        <section className="rp-card rp-pad">
          <CardHead title="Unidades com mais erros de bipagem" sub="Onde mais se erra ao bipar" />
          {r.units.length ? (
            <BarList
              label="Unidades com mais erros de bipagem"
              rows={r.units.map((u) => ({
                key: u.branch ?? "-",
                label: u.branch ?? "Sem unidade",
                value: u.errors,
                pct: u.errorPct,
                tip: `${u.branch ?? "Sem unidade"}: ${fInt(u.errors)} erros em ${fInt(u.scans + u.errors)} bipagens`,
              }))}
            />
          ) : (
            <span className="rp-note">Nenhum erro de bipagem no período.</span>
          )}
          <span className="rp-foot">Erros por unidade e, à direita, a taxa sobre as bipagens da unidade.</span>
        </section>
        <Shifts r={r} admin={me.role === "admin"} />
      </div>

      <SecHead title="Tempo de operação por colaborador" sub="Quanto cada um leva para fechar uma carga" />
      <CollabTable rows={r.collaborators} teamAvgSec={r.team.avgLoadSec} />

      <SecHead title="Mais análises" sub="Para olhar além do básico" />
      <div className="rp-grid rp-g-three">
        <section className="rp-card rp-pad">
          <CardHead title="Movimento por hora do dia" sub="Quando a operação mais pesa" />
          <Heatmap grid={r.heatmap} />
          <div className="rp-scale" aria-hidden>
            Menos
            <span>
              {[0, 1, 2, 3, 4].map((l) => (
                <i key={l} className={`rp-cell l${l}`} />
              ))}
            </span>
            Mais
          </div>
          <span className="rp-foot">Volumes bipados por dia da semana e hora. Passar o mouse mostra o valor da hora.</span>
        </section>
        <section className="rp-card rp-pad">
          <CardHead title="Por que as cargas pararam" sub="Cargas encerradas sem concluir" />
          <div className="rp-hero">
            <span className="rp-big-32">{fInt(r.stops.stopped)}</span>
            <span>
              cargas interrompidas de {fInt(r.stops.started)}
              {r.stops.started ? ` (${fOne((r.stops.stopped / r.stops.started) * 100)}%)` : ""}
            </span>
          </div>
          {r.stops.reasons.length ? (
            <BarList
              label="Motivos das cargas encerradas sem concluir"
              rows={r.stops.reasons.map((s) => ({
                key: s.reason,
                label: s.label,
                value: s.count,
                pct: r.stops.stopped ? (s.count / r.stops.stopped) * 100 : null,
                tip: `${s.label}: ${fInt(s.count)} cargas`,
              }))}
            />
          ) : (
            <span className="rp-note">Nenhuma carga encerrada sem concluir.</span>
          )}
          <span className="rp-foot">Motivo registrado quando a carga terminou sem concluir.</span>
        </section>
        <section className="rp-card rp-pad">
          <CardHead title="Coletores com mais erros" sub="Aparelhos que mais erram" />
          {r.devices.length ? (
            <BarList
              label="Coletores com mais erros"
              rows={r.devices.map((d) => ({
                key: d.id,
                label: (
                  <>
                    {d.name}
                    {d.appVersion && (
                      <span className={`rp-ver${d.outdated ? " old" : ""}`} title={d.outdated ? "versão antiga do app" : "versão do app"}>
                        {d.appVersion}
                        {d.outdated && <span className="sr-only"> (versão antiga)</span>}
                      </span>
                    )}
                  </>
                ),
                value: d.errors,
                pct: d.errorPct,
                tip: `${d.name}: ${fInt(d.errors)} erros em ${fInt(d.scans + d.errors)} bipagens`,
              }))}
            />
          ) : (
            <span className="rp-note">Nenhum erro de bipagem no período.</span>
          )}
          <span className="rp-foot">
            Erros no período e taxa sobre as bipagens do aparelho. A versão do app aparece ao lado
            {outdated ? `: ${outdated} dos ${r.devices.length} estão em versão antiga.` : "."}
          </span>
        </section>
      </div>
    </div>
  );
}
