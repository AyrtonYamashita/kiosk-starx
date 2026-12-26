"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type ReactNode } from "react";
import { Avatar, Button, EmptyState, Icon, PageHeader, Select, Table, Td, Th, Tr, useToast, type SortDir } from "@/ds";
import type { OpsReport, ReportCollaborator, ReportSummary } from "@/lib/api";
import { reportCsv } from "./csv";
import { fHour, fInt, fOne, fPct, fSec, fSpan } from "./fmt";
import { ShiftsEditor } from "./ShiftsEditor";
import s from "./reports.module.css";

const PERIODS = [7, 30, 90];
const DAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

export function ReportsView({ r, unit, admin }: { r: OpsReport; unit: string; admin: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [more, setMore] = useState(false);
  const toast = useToast();
  const days = r.period.days;
  const cur = r.summary.current;

  const go = (d: number, u: string) => {
    const q = new URLSearchParams();
    if (d !== 30) q.set("days", String(d));
    if (u) q.set("unit", u);
    start(() => router.push(q.toString() ? `/reports?${q}` : "/reports"));
  };

  const fmtDay = new Intl.DateTimeFormat("pt-BR", { timeZone: r.period.timeZone, day: "2-digit", month: "2-digit" });
  const fmtFull = new Intl.DateTimeFormat("pt-BR", { timeZone: r.period.timeZone, day: "2-digit", month: "2-digit", year: "numeric" });
  const range = `${fmtDay.format(new Date(r.period.from))} a ${fmtFull.format(new Date(r.period.to))}`;

  const exportCsv = () => {
    const blob = new Blob([reportCsv(r, range)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `relatorios-${days}d${r.branch ? "-" + r.branch.replace(/[^\w-]+/g, "_") : ""}-${r.period.to.slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.show({ tone: "success", title: "Exportação iniciada", message: "O arquivo do período (CSV, abre no Excel) está sendo baixado." });
  };

  const controls = (
    <>
      <Select aria-label="Período" value={String(days)} onChange={(e) => go(Number(e.target.value), unit)} controlClassName={s.selPeriod}>
        {PERIODS.map((d) => (
          <option key={d} value={d}>
            {d} dias
          </option>
        ))}
      </Select>
      <Select aria-label="Unidade" value={unit} onChange={(e) => go(days, e.target.value)} controlClassName={s.selUnit}>
        <option value="">Todas as unidades</option>
        {r.branches.map((b) => (
          <option key={b} value={b}>
            {b}
          </option>
        ))}
      </Select>
    </>
  );

  return (
    <div className={s.page} aria-busy={pending || undefined}>
      <PageHeader
        title="Relatórios"
        subtitle="Análise consolidada da operação"
        actions={
          <div className={s.headTools}>
            <span className={s.range}>{range}</span>
            {controls}
            <Button variant="secondary" icon="baixar" onClick={exportCsv}>
              Exportar
            </Button>
          </div>
        }
      />
      {/* celular: filtros e exportar abaixo do título (Proto-Relatorios-mobile) */}
      <div className={s.mobileTools}>
        <div className={s.mobileSelects}>{controls}</div>
        <div className={s.mobileRow}>
          <span className={s.range}>{range}</span>
          <Button variant="secondary" size="sm" icon="baixar" onClick={exportCsv}>
            Exportar
          </Button>
        </div>
      </div>

      {cur.started === 0 && (
        <EmptyState icon="relatorios" title={`Nenhuma carga ${unit ? `na unidade ${unit} ` : ""}nos últimos ${days} dias`}>
          Escolha outro período ou outra unidade.
        </EmptyState>
      )}

      <Summary cur={cur} prev={r.summary.previous} days={days} />
      <Highlights r={r} />

      <h2 className={s.mobileSection}>Análise de erros</h2>
      <div className={s.grid2}>
        <TopErrors r={r} />
        <ErrorLoads r={r} />
        <Units r={r} />
        <Shifts r={r} admin={admin} />
      </div>

      <CollabTable rows={r.collaborators} teamAvgSec={r.team.avgLoadSec} />

      <div className={s.moreHead}>
        <h2 className={s.h2}>Mais análises</h2>
        <Button variant="secondary" iconEnd={more ? "seta-cima" : "seta-baixo"} onClick={() => setMore((v) => !v)} aria-expanded={more} aria-controls="mais-analises">
          {more ? "Recolher" : "Expandir"}
        </Button>
      </div>
      {more && (
        <div id="mais-analises" className={s.more}>
          <Heatmap grid={r.heatmap} />
          <div className={s.grid2}>
            <Stops r={r} />
            <Devices r={r} />
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ resumo */

/**
 * Variação contra o período anterior. `better` diz para que lado é melhora: em tempo e cargas com erro, cair é bom.
 * Sempre com seta e texto, nunca só cor.
 */
function Delta({ diff, text, better, days }: { diff: number | null; text: string; better: "up" | "down"; days: number }) {
  if (diff == null) return <span className={s.vs}>sem período anterior</span>;
  const flat = Math.abs(diff) < 0.05;
  const good = (diff > 0) === (better === "up");
  return (
    <span className={s.deltaWrap}>
      <span className={`${s.delta} ${flat ? s.flat : good ? s.good : s.bad}`}>
        <Icon name={flat ? "menos" : diff > 0 ? "subiu" : "desceu"} size={14} />
        {flat ? "estável" : text}
        <span className="sr-only">{flat ? "" : good ? ", melhorou" : ", piorou"}</span>
      </span>
      <span className={s.vs}>vs. {days} dias anteriores</span>
    </span>
  );
}

const relPct = (c: number, p: number) => (p > 0 ? ((c - p) / p) * 100 : null);
const signed = (v: number, unit: string) => `${v > 0 ? "+" : "−"}${fOne(Math.abs(v))}${unit}`;

function Kpi({ title, value, delta }: { title: string; value: string; delta: ReactNode }) {
  return (
    <section className={s.kpi}>
      <h3 className={s.kpiTitle}>{title}</h3>
      <span className={s.kpiValue}>{value}</span>
      {delta}
    </section>
  );
}

function Summary({ cur, prev, days }: { cur: ReportSummary; prev: ReportSummary; days: number }) {
  const has = prev.started > 0;
  const dConcl = has ? relPct(cur.concluded, prev.concluded) : null;
  const dVol = has ? relPct(cur.volumes, prev.volumes) : null;
  const dTime = has && cur.avgLoadSec != null && prev.avgLoadSec ? relPct(cur.avgLoadSec, prev.avgLoadSec) : null;
  const dErr = has ? relPct(cur.withErrors, prev.withErrors) : null;
  const dOk = has && cur.okScansPct != null && prev.okScansPct != null ? cur.okScansPct - prev.okScansPct : null;
  return (
    <div className={s.kpis}>
      <Kpi title="Cargas concluídas" value={fInt(cur.concluded)} delta={<Delta diff={dConcl} text={dConcl == null ? "" : signed(dConcl, "%")} better="up" days={days} />} />
      <Kpi title="Volumes bipados" value={fInt(cur.volumes)} delta={<Delta diff={dVol} text={dVol == null ? "" : signed(dVol, "%")} better="up" days={days} />} />
      <Kpi title="Tempo médio por carga" value={fSpan(cur.avgLoadSec)} delta={<Delta diff={dTime} text={dTime == null ? "" : signed(dTime, "%")} better="down" days={days} />} />
      <Kpi title="Cargas com erro" value={fInt(cur.withErrors)} delta={<Delta diff={dErr} text={dErr == null ? "" : signed(dErr, "%")} better="down" days={days} />} />
      <Kpi title="Bipagens sem erro" value={cur.okScansPct == null ? "—" : `${fPct(cur.okScansPct)}%`} delta={<Delta diff={dOk} text={dOk == null ? "" : signed(dOk, " p.p.")} better="up" days={days} />} />
    </div>
  );
}

/* ------------------------------------------------------------------ destaques */

function Highlights({ r }: { r: OpsReport }) {
  const { mostActive, mostEfficient, fastest, fewestErrors, rules } = r.highlights;
  const items: { title: string; who: ReportCollaborator | null; note: string; empty: string }[] = [
    { title: "Mais ativo", who: mostActive, note: `${fInt(mostActive?.operations ?? 0)} ${mostActive?.operations === 1 ? "carga" : "cargas"}`, empty: "Nenhuma carga no período" },
    {
      title: "Mais eficiente",
      who: mostEfficient,
      note: `${fInt(mostEfficient?.volumesPerHour ?? 0)} volumes por hora`,
      empty: `Ninguém com ${rules.efficientMinLoads} cargas ou mais`,
    },
    { title: "Mais rápido", who: fastest, note: `${fSec(fastest?.avgIntervalSec ?? null)} s entre bipagens`, empty: `Ninguém com ${rules.fastestMinVolumes} volumes ou mais` },
    {
      title: "Menos erros",
      who: fewestErrors,
      note: `${fPct(fewestErrors?.errorPct ?? null)}% de bipagens com erro`,
      empty: `Ninguém com ${rules.fewestErrorsMinLoads ?? 10} cargas ou mais`,
    },
  ];
  return (
    <section className={s.highlights} aria-labelledby="destaques">
      <h2 id="destaques" className={s.mobileSection}>
        Destaques
      </h2>
      <ul className={s.hlList}>
        {items.map((h) => (
          <li key={h.title} className={s.hl}>
            {h.who ? <Avatar name={h.who.user} /> : <span className={s.hlNone} aria-hidden />}
            <span className={s.hlText}>
              <span className={s.hlTitle}>{h.title}</span>
              <span className={s.hlWho}>{h.who?.user ?? "—"}</span>
            </span>
            <span className={s.hlNote}>{h.who ? h.note : h.empty}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ cartões */

function Card({ title, sub, children, foot, id }: { title: string; sub?: string; children: ReactNode; foot?: ReactNode; id?: string }) {
  return (
    <section className={s.card} aria-labelledby={id}>
      <div className={s.cardHead}>
        <h3 id={id} className={s.cardTitle}>
          {title}
        </h3>
        {sub && <p className={s.cardSub}>{sub}</p>}
      </div>
      {children}
      {foot && <div className={s.cardFoot}>{foot}</div>}
    </section>
  );
}

/** Lista com barra fina: rótulo, barra (proporcional ao maior) e valor escrito. */
function Bars({ rows, tone, label, rank }: { rows: { key: string; label: ReactNode; value: number; text: string; tip: string }[]; tone: "danger" | "warning" | "primary"; label: string; rank?: boolean }) {
  const max = Math.max(1, ...rows.map((x) => x.value));
  return (
    <ol className={rank ? `${s.bars} ${s.ranked}` : s.bars} aria-label={label}>
      {rows.map((x, i) => (
        <li key={x.key} className={s.barRow} title={x.tip}>
          {rank && <span className={s.rank}>{i + 1}º</span>}
          <span className={s.barLabel}>{x.label}</span>
          <span className={s.track} aria-hidden>
            <span className={`${s.fill} ${s[tone]}`} style={{ width: `${Math.max(1, (x.value / max) * 100)}%` }} />
          </span>
          <span className={s.barValue}>{x.text}</span>
        </li>
      ))}
    </ol>
  );
}

function TopErrors({ r }: { r: OpsReport }) {
  return (
    <Card id="erros-comuns" title="Erros mais comuns" sub="Mensagens originais do SSW" foot={r.errors.total ? `${fInt(r.errors.total)} erros no período` : undefined}>
      {r.errors.top.length ? (
        <Bars
          label="Erros mais comuns"
          tone="danger"
          rows={r.errors.top.map((e) => ({
            key: e.key ?? e.message,
            label: e.message,
            value: e.count,
            text: fInt(e.count),
            tip: `${e.message}: ${fInt(e.count)} erros${r.errors.total ? ` (${fOne((e.count / r.errors.total) * 100)}% do total)` : ""}`,
          }))}
        />
      ) : (
        <p className={s.none}>Nenhum erro de bipagem no período.</p>
      )}
    </Card>
  );
}

function ErrorLoads({ r }: { r: OpsReport }) {
  const c = r.summary.current;
  const pct = c.errorLoadsPct;
  const weeks = r.errors.weekly.map((w) => ({ ...w, pct: w.started ? (w.withErrors / w.started) * 100 : null }));
  const known = weeks.filter((w) => w.pct != null);
  const trend = known.length > 1 ? known[known.length - 1].pct! - known[0].pct! : null;
  const max = Math.max(1, ...weeks.map((w) => w.pct ?? 0));
  return (
    <Card
      id="cargas-erro"
      title="Cargas bipadas com erro"
      sub="Tendência semanal"
      foot={`${fInt(c.withErrors)} de ${fInt(c.started)} cargas iniciadas tiveram ao menos um erro exibido no coletor.`}
    >
      <div className={s.hero}>
        <span className={s.heroValue}>{pct == null ? "—" : `${fPct(pct)}%`}</span>
        {trend != null && Math.abs(trend) >= 0.05 && (
          <span className={`${s.delta} ${trend > 0 ? s.bad : s.good}`}>
            <Icon name={trend > 0 ? "subiu" : "desceu"} size={14} />
            {signed(trend, " p.p.")} em {known.length} semanas
          </span>
        )}
      </div>
      <div className={s.track} role="img" aria-label={`${pct == null ? "—" : fPct(pct)}% das cargas com erro`}>
        <span className={`${s.fill} ${s.danger}`} style={{ width: `${Math.min(100, pct ?? 0)}%` }} />
      </div>
      {weeks.length > 0 && (
        <ol className={s.weeks} aria-label="Cargas com erro por semana">
          {weeks.map((w, i) => {
            const last = i === weeks.length - 1;
            const label = `${w.week.slice(8, 10)}/${w.week.slice(5, 7)}`;
            return (
              <li key={w.week} className={s.week} title={`Semana de ${label}: ${fInt(w.withErrors)} de ${fInt(w.started)} cargas com erro`}>
                <span className={s.weekPct}>{w.pct == null ? "—" : `${fPct(w.pct)}%`}</span>
                <span className={s.weekCol} aria-hidden>
                  <span className={last ? `${s.weekBar} ${s.weekLast}` : s.weekBar} style={{ height: `${Math.max(4, ((w.pct ?? 0) / max) * 100)}%` }} />
                </span>
                <span className={s.weekLabel}>{last ? "Esta semana" : `Sem. ${label}`}</span>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

function Units({ r }: { r: OpsReport }) {
  return (
    <Card id="unidades-erros" title="Unidades com mais erros" sub="Ranking no período">
      {r.units.length ? (
        <Bars
          label="Unidades com mais erros de bipagem"
          tone="danger"
          rank
          rows={r.units.map((u) => ({
            key: u.branch ?? "-",
            label: u.branch ?? "Sem unidade",
            value: u.errors,
            text: fInt(u.errors),
            tip: `${u.branch ?? "Sem unidade"}: ${fInt(u.errors)} erros em ${fInt(u.scans + u.errors)} bipagens (${fPct(u.errorPct)}%)`,
          }))}
        />
      ) : (
        <p className={s.none}>Nenhum erro de bipagem no período.</p>
      )}
    </Card>
  );
}

function Shifts({ r, admin }: { r: OpsReport; admin: boolean }) {
  return (
    <Card
      id="turnos"
      title="Tempo médio por turno"
      sub="Duração média de uma carga, pelo horário em que começou"
      foot={
        <span className={s.footRow}>
          <span>Média geral: {fSpan(r.summary.current.avgLoadSec)} por carga</span>
          {admin && <ShiftsEditor shifts={r.shifts.map((x) => ({ name: x.name, start: x.start }))} />}
        </span>
      }
    >
      <Bars
        label="Tempo médio por turno"
        tone="primary"
        rows={r.shifts.map((x) => ({
          key: x.name,
          label: (
            <span className={s.shiftLabel}>
              {x.name}
              <span className={s.shiftHours}>
                {fHour(x.start)} às {fHour(x.end)}
              </span>
            </span>
          ),
          value: x.avgLoadSec ?? 0,
          text: fSpan(x.avgLoadSec),
          tip: `${x.name}: ${fSpan(x.avgLoadSec)} em ${fInt(x.loads)} cargas concluídas`,
        }))}
      />
    </Card>
  );
}

/* ------------------------------------------------------------------ colaboradores */

type Key = "user" | "operations" | "avgLoadSec" | "volumes" | "volumesPerHour" | "avgIntervalSec" | "errorPct";
const PAGE = 10;

function CollabTable({ rows, teamAvgSec }: { rows: ReportCollaborator[]; teamAvgSec: number | null }) {
  const [sort, setSort] = useState<{ key: Key; dir: SortDir }>({ key: "avgLoadSec", dir: "asc" });
  const [all, setAll] = useState(false);
  const sorted = useMemo(() => {
    const v = (c: ReportCollaborator) => (sort.key === "user" ? c.user : c[sort.key]);
    return [...rows].sort((a, b) => {
      const x = v(a);
      const y = v(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      const c = typeof x === "string" ? x.localeCompare(String(y), "pt-BR") : (x as number) - (y as number);
      return sort.dir === "asc" ? c : -c;
    });
  }, [rows, sort]);
  const list = all ? sorted : sorted.slice(0, PAGE);
  // tempo, intervalo e erros: menor é melhor, começa do menor; o resto começa do maior
  const pick = (key: Key) =>
    setSort((x) => (x.key === key ? { key, dir: x.dir === "asc" ? "desc" : "asc" } : { key, dir: ["user", "avgLoadSec", "avgIntervalSec", "errorPct"].includes(key) ? "asc" : "desc" }));
  const dir = (k: Key): SortDir | null => (sort.key === k ? sort.dir : null);
  const assert = (c: ReportCollaborator) => (c.errorPct == null ? "—" : `${fPct(100 - c.errorPct)}%`);

  return (
    <section className={s.collab} aria-labelledby="tempo-colab">
      <div className={s.sectionHead}>
        <h2 id="tempo-colab" className={s.h2}>
          Tempo de operação por colaborador
        </h2>
        <p className={s.sectionSub}>Média da equipe: {fSpan(teamAvgSec)} por carga</p>
      </div>
      {rows.length === 0 ? (
        <p className={s.none}>Nenhum colaborador com carga no período.</p>
      ) : (
        <>
          <Table caption="Tempo de operação por colaborador" frameClassName={s.frame}>
            <thead>
              <tr>
                <Th sort={dir("user")} onSort={() => pick("user")}>
                  Colaborador
                </Th>
                <Th num sort={dir("operations")} onSort={() => pick("operations")} className={s.cNum}>
                  Cargas
                </Th>
                <Th num sort={dir("avgLoadSec")} onSort={() => pick("avgLoadSec")} className={s.cTime}>
                  Tempo médio por carga
                </Th>
                <Th num sort={dir("volumes")} onSort={() => pick("volumes")} className={`${s.cNum} ${s.cHideTab}`}>
                  Volumes
                </Th>
                <Th num sort={dir("volumesPerHour")} onSort={() => pick("volumesPerHour")} className={s.cNum}>
                  Ritmo
                </Th>
                <Th num sort={dir("avgIntervalSec")} onSort={() => pick("avgIntervalSec")} className={`${s.cNum} ${s.cHideTab}`}>
                  Entre bipagens
                </Th>
                <Th num sort={dir("errorPct")} onSort={() => pick("errorPct")} className={s.cNum}>
                  Assertividade
                </Th>
              </tr>
            </thead>
            <tbody>
              {list.map((c) => (
                <Tr key={c.user}>
                  <Td truncate className={s.cName}>
                    <Link href={`/cargas?user=${encodeURIComponent(c.user)}`} prefetch={false} className={s.userLink} aria-label={`Ver as cargas de ${c.user}`}>
                      {c.user}
                    </Link>
                  </Td>
                  <Td num>{fInt(c.operations)}</Td>
                  <Td num className={s.nowrap}>
                    {fSpan(c.avgLoadSec)}
                  </Td>
                  <Td num className={s.cHideTab}>
                    {fInt(c.volumes)}
                  </Td>
                  <Td num className={s.nowrap}>
                    {c.volumesPerHour == null ? "—" : `${fInt(c.volumesPerHour)} vol/h`}
                  </Td>
                  <Td num className={`${s.nowrap} ${s.cHideTab}`}>
                    {c.avgIntervalSec == null ? "—" : `${fSec(c.avgIntervalSec)} s`}
                  </Td>
                  <Td num>{assert(c)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <ol className={s.collabCards} aria-label="Tempo médio por carga e assertividade">
            {list.map((c) => (
              <li key={c.user} className={s.collabCard}>
                <span className={s.collabName}>{c.user}</span>
                <span className={s.collabVals}>
                  {fSpan(c.avgLoadSec)} · {assert(c)}
                </span>
              </li>
            ))}
          </ol>
          {rows.length > PAGE && (
            <Button variant="tertiary" className={s.seeAll} onClick={() => setAll((v) => !v)}>
              {all ? "Mostrar menos" : `Ver todos os ${fInt(rows.length)} colaboradores`}
            </Button>
          )}
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ mais análises */

function Heatmap({ grid }: { grid: number[][] }) {
  const active = Array.from({ length: 24 }, (_, h) => grid.some((row) => row[h] > 0));
  let lo = active.indexOf(true);
  let hi = active.lastIndexOf(true);
  if (lo < 0) [lo, hi] = [6, 21];
  lo = Math.min(lo, 6);
  hi = Math.max(hi, 21);
  const hours = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const max = Math.max(1, ...grid.flat());
  const level = (v: number) => (v <= 0 ? 0 : Math.min(4, Math.ceil((v / max) * 4)));
  // dia e hora de maior movimento, para o subtítulo
  let peak = { d: 0, h: 0, v: 0 };
  grid.forEach((row, d) => row.forEach((v, h) => v > peak.v && (peak = { d, h, v })));
  return (
    <Card
      id="movimento-hora"
      title="Movimento por hora do dia"
      sub={peak.v ? `Volumes bipados por dia da semana e hora. O pico é ${DAYS[peak.d].toLowerCase()}, às ${peak.h}h.` : "Volumes bipados por dia da semana e hora."}
    >
      <div className={s.heatWrap}>
        <div className={s.heat} style={{ gridTemplateColumns: `32px repeat(${hours.length}, minmax(14px, 1fr))` }} role="table" aria-label="Volumes bipados por dia da semana e hora">
          {grid.map((row, d) => (
            <div key={d} role="row" className={s.heatRow}>
              <span role="rowheader" className={s.heatDay}>
                {DAYS[d]}
              </span>
              {hours.map((h) => (
                <span key={h} role="cell" className={`${s.cell} ${s[`l${level(row[h])}`]}`} title={`${DAYS[d]}, ${h}h: ${fInt(row[h])} volumes`} aria-label={`${DAYS[d]}, ${h}h: ${fInt(row[h])} volumes`} />
              ))}
            </div>
          ))}
          <div className={s.heatRow} aria-hidden>
            <span />
            {hours.map((h) => (
              <span key={h} className={s.heatHour}>
                {String(h).padStart(2, "0")}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className={s.scale} aria-hidden>
        Menos
        {[0, 1, 2, 3, 4].map((l) => (
          <i key={l} className={`${s.cell} ${s[`l${l}`]}`} />
        ))}
        Mais
      </div>
    </Card>
  );
}

function Stops({ r }: { r: OpsReport }) {
  const total = r.stops.stopped;
  return (
    <Card
      id="paradas"
      title="Por que as cargas pararam"
      sub={`${fInt(total)} de ${fInt(r.stops.started)} cargas encerradas sem concluir${r.stops.started ? ` (${fOne((total / r.stops.started) * 100)}%)` : ""}`}
    >
      {r.stops.reasons.length ? (
        <Bars
          label="Motivos das cargas encerradas sem concluir"
          tone="warning"
          rows={r.stops.reasons.map((x) => ({
            key: x.reason,
            label: x.label,
            value: x.count,
            text: total ? `${Math.round((x.count / total) * 100)}%` : fInt(x.count),
            tip: `${x.label}: ${fInt(x.count)} ${x.count === 1 ? "carga" : "cargas"}`,
          }))}
        />
      ) : (
        <p className={s.none}>Nenhuma carga encerrada sem concluir.</p>
      )}
    </Card>
  );
}

function Devices({ r }: { r: OpsReport }) {
  const old = r.devices.filter((d) => d.outdated).length;
  return (
    <Card id="coletores-erros" title="Coletores com mais erros" sub={old ? `Ranking e versão do app: ${old} de ${r.devices.length} em versão antiga` : "Ranking e versão instalada do app"}>
      {r.devices.length ? (
        <ol className={s.devices}>
          {r.devices.map((d, i) => (
            <li key={d.id} className={s.device} title={`${d.name}: ${fInt(d.errors)} erros em ${fInt(d.scans + d.errors)} bipagens (${fPct(d.errorPct)}%)`}>
              <span className={s.rank}>{i + 1}º</span>
              <Link href={`/devices/${d.id}`} prefetch={false} className={s.devLink}>
                {d.name}
              </Link>
              <span className={s.devErrors}>{fInt(d.errors)}</span>
              <span className={d.outdated ? `${s.ver} ${s.verOld}` : s.ver}>
                {d.outdated && <Icon name="alerta" size={14} />}
                {d.appVersion ?? "—"}
                {d.outdated && <span className="sr-only"> (versão antiga)</span>}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className={s.none}>Nenhum erro de bipagem no período.</p>
      )}
    </Card>
  );
}
