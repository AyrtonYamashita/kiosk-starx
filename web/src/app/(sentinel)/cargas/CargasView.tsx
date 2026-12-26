"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  Badge, Button, ButtonLink, Checkbox, ChoiceGroup, Chip, Chips, DatePicker, EmptyState, Field, PageHeader,
  RowLink, SearchInput, Select, Table, Td, Th, Tr,
} from "@/ds";
import type { OpsHistory } from "@/lib/api";
import { TZ } from "@/lib/format";
import { loadStatus, type LoadBar } from "@/lib/loadStatus";
import { fmtDuration, fmtMoney, fmtQty, fmtTime } from "@/lib/opsFormat";
import { FilterCount, FilterPanel } from "../FilterPanel";
import s from "./cargas.module.css";
import { FILTER_KEYS, type CargasFilters } from "./filters";

export type { CargasFilters };
type Op = OpsHistory["operations"][number];

/** situações do filtro (várias ao mesmo tempo, separadas por vírgula no endereço) */
const SITUATIONS: { value: string; label: string }[] = [
  { value: "open", label: "Em andamento" },
  { value: "complete", label: "Concluída" },
  { value: "divergent", label: "Com divergência" },
  { value: "stopped", label: "Interrompida" },
];
// valores antigos (links de outras telas) continuam com nome
const STATUS_LABEL: Record<string, string> = {
  ...Object.fromEntries(SITUATIONS.map((x) => [x.value, x.label])),
  concluded: "Concluídas (todas)",
  interrupted: "Interrompida pelo operador",
  left: "Saiu sem concluir",
  replaced: "Trocou de placa",
  signal_lost: "Perdeu o sinal",
};
const statusList = (v?: string) => (v ? v.split(",").filter(Boolean) : []);
const countFilters = (f: CargasFilters) =>
  (f.from || f.to ? 1 : 0) + statusList(f.status).length + FILTER_KEYS.filter((k) => k !== "from" && k !== "to" && k !== "status" && f[k]).length;

/** atalhos de situação (celular, Proto-Cargas-mobile): uma situação por vez */
const QUICK: { label: string; status?: string }[] = [{ label: "Todas" }, ...SITUATIONS.map((x) => ({ label: x.label, status: x.value }))];

const statusOf = (o: Op) => loadStatus(o);

const ymd = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
const daysAgo = (n: number) => ymd(new Date(Date.now() - n * 86_400_000));
const when = (iso: string) =>
  `${new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit" })} ${fmtTime(iso)}`;
const short = (v: string) => v.slice(8, 10) + "/" + v.slice(5, 7);

type Period = "" | "today" | "yesterday" | "7" | "30" | "custom";
function periodOf(f: CargasFilters): Period {
  if (!f.from && !f.to) return "";
  const t = daysAgo(0);
  if (f.from === t && f.to === t) return "today";
  if (f.from === daysAgo(1) && f.to === daysAgo(1)) return "yesterday";
  if (f.from === daysAgo(6) && f.to === t) return "7";
  if (f.from === daysAgo(29) && f.to === t) return "30";
  return "custom";
}
function periodRange(p: Period): Pick<CargasFilters, "from" | "to"> {
  if (p === "today") return { from: daysAgo(0), to: daysAgo(0) };
  if (p === "yesterday") return { from: daysAgo(1), to: daysAgo(1) };
  if (p === "7") return { from: daysAgo(6), to: daysAgo(0) };
  if (p === "30") return { from: daysAgo(29), to: daysAgo(0) };
  return {};
}
const PERIODS: { value: Period; label: string }[] = [
  { value: "", label: "Qualquer data" },
  { value: "today", label: "Hoje" },
  { value: "yesterday", label: "Ontem" },
  { value: "7", label: "Últimos 7 dias" },
  { value: "30", label: "Últimos 30 dias" },
  { value: "custom", label: "Escolher datas" },
];

const hrefOf = (f: CargasFilters, before?: string | null) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v) q.set(k, v);
  if (before) q.set("before", before);
  const t = q.toString();
  return t ? `/cargas?${t}` : "/cargas";
};
/** detalhe da carga (por enquanto a tela de detalhe ao vivo, que abre a carga pelo id) */
const detailHref = (o: Op) => `/operations/${o.device.id}?op=${o.id}`;

export function CargasView({ data, filters, before }: { data: OpsHistory; filters: CargasFilters; before: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const go = (f: CargasFilters) => start(() => router.push(hrefOf(f)));
  const fnLabel = (v: string) => data.functions.find((x) => x.value === v)?.label ?? v;

  // filtros aplicados viram chips removíveis
  const period = periodOf(filters);
  const applied: { key: string; label: string; drop: (keyof CargasFilters)[]; status?: string }[] = [];
  if (period) applied.push({ key: "period", label: period === "custom" ? `${filters.from ? short(filters.from) : "…"} a ${filters.to ? short(filters.to) : "hoje"}` : PERIODS.find((p) => p.value === period)!.label, drop: ["from", "to"] });
  for (const v of statusList(filters.status))
    applied.push({ key: "status-" + v, label: STATUS_LABEL[v] ?? v, drop: [], status: v });
  if (filters.errors) applied.push({ key: "errors", label: filters.errors === "with" ? "Com erros de bipagem" : "Sem erros de bipagem", drop: ["errors"] });
  if (filters.fn) applied.push({ key: "fn", label: fnLabel(filters.fn), drop: ["fn"] });
  if (filters.branch) applied.push({ key: "branch", label: filters.branch, drop: ["branch"] });
  if (filters.user) applied.push({ key: "user", label: filters.user, drop: ["user"] });
  if (filters.who) applied.push({ key: "who", label: `Colaborador “${filters.who}”`, drop: ["who"] });
  if (filters.device) applied.push({ key: "device", label: `Coletor “${filters.device.toUpperCase()}”`, drop: ["device"] });
  if (filters.plate) applied.push({ key: "plate", label: `Placa ${filters.plate.toUpperCase()}`, drop: ["plate"] });
  const dropChip = (a: (typeof applied)[number]) =>
    a.status ? { ...filters, status: statusList(filters.status).filter((x) => x !== a.status).join(",") || undefined } : without(a.drop);
  const without = (keys: (keyof CargasFilters)[]) => Object.fromEntries(Object.entries(filters).filter(([k]) => !keys.includes(k as keyof CargasFilters))) as CargasFilters;

  const nActive = countFilters(filters);
  const ops = data.operations;
  const count = `${ops.length} ${ops.length === 1 ? "carga" : "cargas"}${data.next || before ? " nesta página" : ""}`;
  const quickOn = (q: { status?: string }) => (q.status ?? "") === (filters.status ?? "");

  return (
    <div className={s.page}>
      <PageHeader
        title="Cargas"
        subtitle={applied.length ? `${count} com esses filtros` : count}
        actions={
          <Button variant="secondary" icon="filtro" onClick={() => setOpen(true)}>
            Filtros<FilterCount n={nActive} />
          </Button>
        }
        mobileActions={<Button variant="secondary" icon="filtro" iconOnly label={nActive ? `Filtros (${nActive} ativos)` : "Filtros"} onClick={() => setOpen(true)} />}
      />

      <div className={s.toolbar}>
        <Chips className={applied.every((a) => a.status) && statusList(filters.status).length === 1 ? `${s.applied} ${s.quickOnly}` : s.applied} aria-label="Filtros aplicados">
          {applied.map((a) => (
            <Chip key={a.key} active icon="check" onRemove={() => go(dropChip(a))} removeLabel={`Tirar o filtro ${a.label}`}>
              {a.label}
            </Chip>
          ))}
          {applied.length > 0 && (
            <Button variant="tertiary" onClick={() => go({})}>
              Limpar
            </Button>
          )}
        </Chips>
        <Chips className={s.quick} role="group" aria-label="Situação">
          {QUICK.map((q) => {
            const on = quickOn(q);
            return (
              <Chip key={q.label} pressed={on} icon={on ? "check" : undefined} onClick={() => go({ ...without(["status"]), status: q.status })}>
                {q.label}
              </Chip>
            );
          })}
        </Chips>
        <span className={s.order}>Mais recentes primeiro</span>
      </div>

      {ops.length === 0 ? (
        <EmptyState
          icon={applied.length ? "filtro" : "cargas"}
          title={applied.length ? "Nenhuma carga com esses filtros" : "Nenhuma carga registrada ainda"}
          action={
            applied.length ? (
              <Button variant="secondary" onClick={() => go({})}>
                Limpar filtros
              </Button>
            ) : undefined
          }
        >
          {applied.length ? "Tire um filtro ou escolha outro período." : "As cargas aparecem aqui quando os coletores começarem a bipar no SSW."}
        </EmptyState>
      ) : (
        <>
          <Table caption="Cargas, mais recentes primeiro" busy={pending} frameClassName={s.frame}>
            <thead>
              <tr>
                <Th className={s.colWhen}>Início</Th>
                <Th className={s.colPlate}>Placa</Th>
                <Th className={s.colFn}>Função</Th>
                <Th>Colaborador</Th>
                <Th className={s.colDevice}>Coletor</Th>
                <Th className={s.colVol}>Volumes bipados</Th>
                <Th num className={s.colValue}>
                  Valor
                </Th>
                <Th num className={s.colDur}>
                  Duração
                </Th>
                <Th className={s.colState}>Situação</Th>
                <Th className={s.colAction}>
                  <span className="sr-only">Acompanhar</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {ops.map((o) => {
                const st = statusOf(o);
                return (
                  <Tr key={o.id} interactive>
                    <Td className={s.nowrap}>
                      <RowLink href={detailHref(o)} prefetch={false} aria-label={`Carga ${o.realPlate || o.plate} de ${when(o.startedAt)}: abrir detalhe`}>
                        {when(o.startedAt)}
                      </RowLink>
                    </Td>
                    <Td mono className={s.colPlate}>
                      {o.realPlate || o.plate}
                    </Td>
                    <Td className={`${s.colFn} ${s.nowrap}`}>{o.fnLabel}</Td>
                    <Td truncate>{o.user ?? "—"}</Td>
                    <Td className={s.colDevice}>
                      <Link href={`/devices/${o.device.id}`} prefetch={false} className={s.device} aria-label={`Abrir o coletor ${o.device.name}`}>
                        {o.device.name}
                      </Link>
                    </Td>
                    <Td>
                      <Volumes o={o} bar={st.bar} />
                    </Td>
                    <Td num className={`${s.colValue} ${s.nowrap}`}>
                      {fmtMoney(o.totalValue)}
                    </Td>
                    <Td num className={`${s.colDur} ${s.nowrap}`}>
                      {fmtDuration(o.durationSec)}
                    </Td>
                    <Td>
                      <Badge tone={st.tone} icon={st.icon}>
                        {st.label}
                      </Badge>
                    </Td>
                    <Td className={s.colAction}>
                      {!o.endedAt && (
                        <ButtonLink href={`/operations/${o.device.id}`} prefetch={false} size="sm" variant="tertiary" className={s.follow}>
                          Acompanhar
                        </ButtonLink>
                      )}
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>

          <ol className={s.cards} aria-label="Cargas, mais recentes primeiro" aria-busy={pending || undefined}>
            {ops.map((o) => {
              const st = statusOf(o);
              return (
                <li key={o.id} className={s.card}>
                  <div className={s.cardHead}>
                    <Link href={detailHref(o)} prefetch={false} className={s.cardTitle}>
                      <span className={s.cardPlate}>{o.realPlate || o.plate}</span>
                      <span className={s.cardWhen}>
                        {when(o.startedAt)}, {o.fnLabel}
                      </span>
                    </Link>
                    <Badge tone={st.tone} icon={st.icon}>
                      {st.label}
                    </Badge>
                  </div>
                  <Volumes o={o} bar={st.bar} wide />
                  <div className={s.cardRow}>
                    <span>{o.user ?? "—"}</span>
                    <Link href={`/devices/${o.device.id}`} prefetch={false} className={s.device}>
                      {o.device.name}
                    </Link>
                  </div>
                  <div className={s.cardFoot}>
                    <span>{fmtDuration(o.durationSec)}</span>
                    <span>{fmtMoney(o.totalValue)}</span>
                  </div>
                  {!o.endedAt && (
                    <ButtonLink href={`/operations/${o.device.id}`} prefetch={false} variant="tertiary" block>
                      Acompanhar
                    </ButtonLink>
                  )}
                </li>
              );
            })}
          </ol>

          <nav className={s.pager} aria-label="Páginas">
            <span className={s.pagerText}>{count}</span>
            <span className={s.pagerButtons}>
              {before ? (
                <ButtonLink href={hrefOf(filters)} variant="secondary" icon="seta-esquerda">
                  Mais recentes
                </ButtonLink>
              ) : (
                <Button variant="secondary" icon="seta-esquerda" disabled>
                  Mais recentes
                </Button>
              )}
              {data.next ? (
                <ButtonLink href={hrefOf(filters, data.next)} variant="secondary" iconEnd="seta-direita">
                  Mais antigas
                </ButtonLink>
              ) : (
                <Button variant="secondary" iconEnd="seta-direita" disabled>
                  Mais antigas
                </Button>
              )}
            </span>
          </nav>
        </>
      )}

      <FiltersPanel
        open={open}
        onOpenChange={setOpen}
        filters={filters}
        data={data}
        onApply={(f) => {
          setOpen(false);
          go(f);
        }}
      />
    </div>
  );
}

function Volumes({ o, bar, wide }: { o: Op; bar: LoadBar; wide?: boolean }) {
  const pct = o.totalQty > 0 ? Math.min(100, (o.readQty / o.totalQty) * 100) : 0;
  return (
    <span className={wide ? `${s.vol} ${s.volWide}` : s.vol}>
      <span className={s.volText}>
        <strong>{fmtQty(o.readQty)}</strong> / {fmtQty(o.totalQty)}
      </span>
      <span className={s.volTrack} role="progressbar" aria-label="Volumes bipados" aria-valuemin={0} aria-valuemax={o.totalQty} aria-valuenow={o.readQty}>
        <span className={`${s.volFill} ${s[bar]}`} style={{ width: `${pct}%` }} />
      </span>
    </span>
  );
}

/** Painel de filtros (Proto-Cargas): edita uma cópia e só aplica no "Aplicar". */
function FiltersPanel({
  open,
  onOpenChange,
  filters,
  data,
  onApply,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  filters: CargasFilters;
  data: OpsHistory;
  onApply: (f: CargasFilters) => void;
}) {
  const [f, setF] = useState<CargasFilters>(filters);
  const [period, setPeriod] = useState<Period>(periodOf(filters));
  // reabriu: começa do que está aplicado
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setF(filters);
      setPeriod(periodOf(filters));
    }
  }
  const set = (k: keyof CargasFilters, v: string) => setF((x) => ({ ...x, [k]: v || undefined }));
  const pick = (p: Period) => {
    setPeriod(p);
    if (p !== "custom") setF((x) => ({ ...x, from: undefined, to: undefined, ...periodRange(p) }));
  };
  const statuses = statusList(f.status);
  const toggle = (v: string) => {
    const next = statuses.includes(v) ? statuses.filter((x) => x !== v) : [...statuses, v];
    set("status", SITUATIONS.map((x) => x.value).filter((x) => next.includes(x)).join(","));
  };

  return (
    <FilterPanel
      open={open}
      onOpenChange={onOpenChange}
      count={countFilters(f)}
      onClear={() => {
        setF({});
        setPeriod("");
      }}
      onApply={() => onApply(Object.fromEntries(Object.entries(f).filter(([, v]) => v)) as CargasFilters)}
    >
      <Field label="Período">
        <Select value={period} onChange={(e) => pick(e.target.value as Period)}>
          {PERIODS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </Select>
      </Field>
      {period === "custom" && (
        <div className={s.dates}>
          <Field label="De">
            <DatePicker value={f.from ?? ""} onChange={(v) => set("from", v)} max={f.to || daysAgo(0)} />
          </Field>
          <Field label="Até">
            <DatePicker value={f.to ?? ""} onChange={(v) => set("to", v)} min={f.from} max={daysAgo(0)} />
          </Field>
        </div>
      )}
      <ChoiceGroup legend="Situação">
        {SITUATIONS.map((x) => (
          <Checkbox key={x.value} label={x.label} checked={statuses.includes(x.value)} onChange={() => toggle(x.value)} />
        ))}
      </ChoiceGroup>
      <Field label="Função">
        <Select value={f.fn ?? ""} onChange={(e) => set("fn", e.target.value)}>
          <option value="">Todas</option>
          {data.functions.map((x) => (
            <option key={x.value} value={x.value}>
              {x.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Unidade">
        <Select value={f.branch ?? ""} onChange={(e) => set("branch", e.target.value)}>
          <option value="">Todas as unidades</option>
          {(data.branches ?? []).map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Colaborador">
        <SearchInput value={f.who ?? ""} onChange={(e) => set("who", e.target.value)} placeholder="Nome do colaborador" maxLength={80} />
      </Field>
      <Field label="Coletor">
        <SearchInput mono value={f.device ?? ""} onChange={(e) => set("device", e.target.value)} placeholder="Ex.: COL-0219" maxLength={60} />
      </Field>
    </FilterPanel>
  );
}
