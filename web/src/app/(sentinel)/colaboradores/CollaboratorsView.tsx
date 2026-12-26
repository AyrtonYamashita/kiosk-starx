"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  Button, Chip, Chips, EmptyState, Icon, Menu, MenuRadioGroup, PageHeader, Pagination, SearchInput, Table, Td, Th, Tr,
  type SortDir,
} from "@/ds";
import type { Collaborator } from "@/lib/api";
import { relDay } from "@/lib/format";
import { fmtQty } from "@/lib/opsFormat";
import s from "./collaborators.module.css";

type SortKey = "login" | "loads" | "total" | "score";
const SORTS: { key: SortKey; label: string; short: string }[] = [
  { key: "login", label: "Último login", short: "Login" },
  { key: "loads", label: "Cargas", short: "Cargas" },
  { key: "total", label: "Total descarregado", short: "Total" },
  { key: "score", label: "Score", short: "Score" },
];
const PERIODS = [7, 30, 90];
const PER_PAGE = 25;

const value = (c: Collaborator, k: SortKey) =>
  k === "login" ? (c.lastAt ? new Date(c.lastAt).getTime() : 0) : k === "loads" ? c.operations : k === "total" ? c.readQty : (c.score ?? -1);
const tons = (kg: number) => `${(kg / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} t`;
const pctText = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/** Faixas do score: Ótimo 85% ou mais, Regular 70 a 84%, Atenção abaixo de 70%. */
function band(score: number) {
  return score >= 85 ? { tone: "good", label: "Ótimo" } : score >= 70 ? { tone: "warn", label: "Regular" } : { tone: "bad", label: "Atenção" };
}

const loadHref = (c: Collaborator) => (c.lastOperation ? `/operations/${c.lastOperation.deviceId}?op=${c.lastOperation.id}` : null);

export function CollaboratorsView({ days, list, serverTime }: { days: number; list: Collaborator[]; serverTime: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "login", dir: "desc" });
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);

  const rows = useMemo(() => {
    const term = q.trim().toLocaleLowerCase("pt-BR");
    const out = term ? list.filter((c) => c.user.toLocaleLowerCase("pt-BR").includes(term)) : [...list];
    const sign = sort.dir === "asc" ? 1 : -1;
    return out.sort((a, b) => sign * (value(a, sort.key) - value(b, sort.key)) || a.user.localeCompare(b.user, "pt-BR"));
  }, [list, q, sort]);
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const pg = Math.min(page, pages);
  const shown = rows.slice((pg - 1) * PER_PAGE, pg * PER_PAGE);

  // mesmo cabeçalho de novo inverte; outro começa do maior para o menor
  const pick = (key: SortKey) => {
    setSort((x) => (x.key === key ? { key, dir: x.dir === "desc" ? "asc" : "desc" } : { key, dir: "desc" }));
    setPage(1);
  };
  const dirOf = (key: SortKey): SortDir | null => (sort.key === key ? sort.dir : null);
  const setDays = (d: string) => start(() => router.push(d === "30" ? "/colaboradores" : `/colaboradores?days=${d}`));

  const n = list.length;
  const count = `${fmtQty(n)} ${n === 1 ? "colaborador" : "colaboradores"}`;
  const periodLabel = `Últimos ${days} dias`;
  const period = (
    <Menu
      label="Período"
      trigger={
        <Button variant="secondary" icon="calendario">
          {periodLabel}
        </Button>
      }
    >
      <MenuRadioGroup value={String(days)} onValueChange={setDays} options={PERIODS.map((d) => ({ value: String(d), label: `Últimos ${d} dias` }))} />
    </Menu>
  );
  const search = <SearchInput controlClassName={s.search} value={q} onChange={(e) => (setQ(e.target.value), setPage(1))} placeholder="Buscar colaborador" aria-label="Buscar colaborador (usuário do SSW)" maxLength={80} />;

  return (
    <div className={s.page}>
      <PageHeader
        title="Colaboradores"
        subtitle={`${count} com carga nos últimos ${days} dias`}
        actions={
          <>
            {search}
            {period}
          </>
        }
        mobileActions={
          <Menu
            label="Período"
            trigger={
              <Button variant="secondary" icon="calendario" iconOnly label={`Período: ${periodLabel}`} />
            }
          >
            <MenuRadioGroup value={String(days)} onValueChange={setDays} options={PERIODS.map((d) => ({ value: String(d), label: `Últimos ${d} dias` }))} />
          </Menu>
        }
      />

      <div className={s.legend}>
        <p className={s.bands}>
          Score: <span className={s.good}>Ótimo ≥ 85%</span>, <span className={s.warn}>Regular 70 a 84%</span>, <span className={s.bad}>Atenção &lt; 70%</span>
        </p>
        <p className={s.trendNote}>Tendência compara com os {days} dias anteriores</p>
      </div>

      {/* celular: busca e ordenação em atalhos */}
      <div className={s.mobileTools}>
        {search}
        <div className={s.sortRow}>
          <span className={s.sortLabel} id="ordenar">
            Ordenar
          </span>
          <Chips role="group" aria-labelledby="ordenar" className={s.sortChips}>
            {SORTS.map((o) => {
              const on = sort.key === o.key;
              return (
                <Chip key={o.key} pressed={on} onClick={() => pick(o.key)} aria-label={`${o.label}${on ? (sort.dir === "desc" ? ", do maior para o menor" : ", do menor para o maior") : ""}`}>
                  {o.short}
                  {on && <Icon name={sort.dir === "desc" ? "seta-baixo" : "seta-cima"} size={14} />}
                </Chip>
              );
            })}
          </Chips>
        </div>
        <p className={s.mobileCount}>
          {periodLabel}, {q ? `${fmtQty(rows.length)} de ${count}` : count}
        </p>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={q ? "buscar" : "colaboradores"}
          title={q ? `Nenhum colaborador com “${q}”` : `Nenhum colaborador com carga nos últimos ${days} dias`}
          action={
            q ? (
              <Button variant="secondary" onClick={() => setQ("")}>
                Limpar busca
              </Button>
            ) : undefined
          }
        >
          {q ? "Confira o usuário do SSW ou escolha outro período." : "Os colaboradores aparecem aqui quando bipam cargas no SSW."}
        </EmptyState>
      ) : (
        <>
          <Table caption="Colaboradores no período" busy={pending} frameClassName={s.frame}>
            <thead>
              <tr>
                <Th>Colaborador</Th>
                <Th className={s.colLogin} sort={dirOf("login")} onSort={() => pick("login")}>
                  Último login
                </Th>
                <Th className={s.colLoads} sort={dirOf("loads")} onSort={() => pick("loads")}>
                  Cargas
                </Th>
                <Th className={s.colTotal} sort={dirOf("total")} onSort={() => pick("total")}>
                  Total descarregado
                </Th>
                <Th className={s.colScore} sort={dirOf("score")} onSort={() => pick("score")}>
                  Score
                </Th>
                <Th className={s.colTrend}>Tendência</Th>
                <Th className={s.colDevice}>Coletor mais usado</Th>
                <Th className={s.colLoad}>Última carga</Th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <Tr key={c.user}>
                  <Td truncate className={s.name}>
                    {c.user}
                  </Td>
                  <Td className={`${s.colLogin} ${s.nowrap}`}>{relDay(c.lastAt, serverTime)}</Td>
                  <Td className={`${s.colLoads} ${s.tab}`}>{fmtQty(c.operations)}</Td>
                  <Td className={`${s.colTotal} ${s.nowrap}`}>
                    <Total c={c} />
                  </Td>
                  <Td className={s.colScore}>
                    <Score c={c} />
                  </Td>
                  <Td className={`${s.colTrend} ${s.nowrap}`}>
                    <Trend c={c} />
                  </Td>
                  <Td className={s.colDevice}>
                    {c.device ? (
                      <Link href={`/devices/${c.device.id}`} prefetch={false} className={s.link} aria-label={`Abrir o coletor ${c.device.name}`}>
                        {c.device.name}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </Td>
                  <Td className={s.colLoad}>
                    <LastLoad c={c} now={serverTime} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>

          <ol className={s.cards} aria-label="Colaboradores no período" aria-busy={pending || undefined}>
            {shown.map((c) => (
              <li key={c.user} className={s.card}>
                <div className={s.cardHead}>
                  <span className={s.cardWho}>
                    <span className={s.cardName}>{c.user}</span>
                    <span className={s.cardSub}>Último login, {relDay(c.lastAt, serverTime).toLocaleLowerCase("pt-BR")}</span>
                  </span>
                  <Trend c={c} />
                </div>
                <Score c={c} wide />
                <div className={s.cardFacts}>
                  <span>
                    <strong>{fmtQty(c.operations)}</strong> {c.operations === 1 ? "carga" : "cargas"}
                  </span>
                  <Total c={c} />
                </div>
                <div className={s.cardLinks}>
                  <span>
                    Coletor{" "}
                    {c.device ? (
                      <Link href={`/devices/${c.device.id}`} prefetch={false} className={s.link}>
                        {c.device.name}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </span>
                  <span>
                    Última carga{" "}
                    {loadHref(c) ? (
                      <Link href={loadHref(c)!} prefetch={false} className={s.link}>
                        {c.lastOperation!.plate}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </span>
                </div>
              </li>
            ))}
          </ol>

          {pages > 1 && <Pagination page={pg} pageSize={PER_PAGE} total={rows.length} onPage={setPage} label="Páginas dos colaboradores" />}
        </>
      )}
    </div>
  );
}

function Total({ c }: { c: Collaborator }) {
  return (
    <span className={s.total}>
      <strong>{fmtQty(c.readQty)}</strong> vol · {tons(c.readKg)}
    </span>
  );
}

function Score({ c, wide }: { c: Collaborator; wide?: boolean }) {
  if (c.score == null) return <span className={s.muted}>sem bipagem</span>;
  const b = band(c.score);
  return (
    <span className={wide ? `${s.score} ${s.scoreWide}` : s.score} title={`${fmtQty(c.scans)} bipagens aceitas, ${fmtQty(c.scanErrors)} recusadas pelo SSW`}>
      <span className={s.scoreTrack} aria-hidden>
        <span className={`${s.scoreFill} ${s[`fill_${b.tone}`]}`} style={{ width: `${Math.max(2, Math.min(100, c.score))}%` }} />
      </span>
      <span className={s.scoreN}>{pctText(c.score)}</span>
      <span className={`${s.scoreBand} ${s[b.tone]}`}>{b.label}</span>
    </span>
  );
}

function Trend({ c }: { c: Collaborator }) {
  if (c.trend == null) return <span className={s.muted} title="sem bipagem no período anterior para comparar">sem comparação</span>;
  if (c.trend === "flat")
    return (
      <span className={`${s.trend} ${s.flat}`}>
        <Icon name="menos" size={16} /> sem variação
      </span>
    );
  const d = c.trendDelta ?? 0;
  const txt = `${d > 0 ? "+" : "−"}${Math.abs(d).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} p.p.`;
  return (
    <span className={`${s.trend} ${c.trend === "up" ? s.good : s.bad}`} aria-label={`${c.trend === "up" ? "Subiu" : "Caiu"} ${txt.slice(1)}`}>
      <Icon name={c.trend === "up" ? "subiu" : "desceu"} size={16} /> {txt}
    </span>
  );
}

function LastLoad({ c, now }: { c: Collaborator; now: number }) {
  const o = c.lastOperation;
  if (!o) return <>—</>;
  return (
    <Link href={loadHref(c)!} prefetch={false} className={s.load} aria-label={`Abrir a carga ${o.plate}, ${o.fnLabel}`}>
      <span className={s.link}>{o.plate}</span>
      <span className={s.loadSub}>
        {o.open ? "em andamento" : relDay(o.startedAt, now).toLocaleLowerCase("pt-BR")}
      </span>
    </Link>
  );
}
