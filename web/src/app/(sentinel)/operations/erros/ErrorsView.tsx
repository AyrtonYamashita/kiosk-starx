"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  Button, Checkbox, ChoiceGroup, Chip, Chips, DatePicker, EmptyState, Field, Icon, PageHeader, Pagination, RowLink,
  SearchInput, Select, SeverityBars, Table, Td, Th, Tr,
} from "@/ds";
import type { OpsScanErrors } from "@/lib/api";
import { TZ } from "@/lib/format";
import { fmtClock, fmtTime } from "@/lib/opsFormat";
import { useOpsStream } from "@/lib/useOpsStream";
import { FilterCount, FilterPanel } from "../../FilterPanel";
import { PAGE_SIZE, type ErrorsFilters } from "./filters";
import s from "./errors.module.css";

type Sev = 1 | 2 | 3 | 4;
type ErrorRow = OpsScanErrors["errors"][number];
type TypeRow = OpsScanErrors["types"][number];

const LEVELS: Sev[] = [1, 2, 3, 4];
const SEV_LABEL: Record<Sev, string> = { 1: "Baixa", 2: "Média", 3: "Alta", 4: "Crítica" };
const sevList = (v?: string) => (v ? [...new Set(v.split(",").map(Number))].filter((n): n is Sev => n >= 1 && n <= 4).sort() : []);
const fmtN = (n: number) => n.toLocaleString("pt-BR");

const ymd = (ms: number) => new Date(ms).toLocaleDateString("en-CA", { timeZone: TZ });
const short = (v: string) => v.slice(8, 10) + "/" + v.slice(5, 7);

type Period = "today" | "yesterday" | "7" | "30" | "custom";
const PERIODS: { value: Exclude<Period, "custom">; label: string }[] = [
  { value: "today", label: "Hoje" },
  { value: "yesterday", label: "Ontem" },
  { value: "7", label: "7 dias" },
  { value: "30", label: "30 dias" },
];

/** Datas de cada período, contadas do dia de hoje no fuso da operação. */
function rangeOf(p: Exclude<Period, "custom">, now: number): Pick<ErrorsFilters, "from" | "to"> {
  const day = (n: number) => ymd(now - n * 86_400_000);
  if (p === "today") return { from: day(0), to: day(0) };
  if (p === "yesterday") return { from: day(1), to: day(1) };
  // 7 dias é o padrão da API: fica sem datas no endereço
  if (p === "7") return {};
  return { from: day(29), to: day(0) };
}
function periodOf(f: ErrorsFilters, now: number): Period {
  if (!f.from && !f.to) return "7";
  for (const p of PERIODS) {
    const r = rangeOf(p.value, now);
    if (r.from === f.from && r.to === f.to) return p.value;
  }
  if (f.from === ymd(now - 6 * 86_400_000) && (!f.to || f.to === ymd(now))) return "7";
  return "custom";
}
const PERIOD_TEXT: Record<Exclude<Period, "custom">, string> = { today: "hoje", yesterday: "ontem", "7": "nos últimos 7 dias", "30": "nos últimos 30 dias" };

/** filtros que contam no botão (o período padrão de 7 dias não conta) */
const countFilters = (f: ErrorsFilters, now: number) =>
  (periodOf(f, now) === "7" ? 0 : 1) + sevList(f.sev).length + (["type", "who", "dev", "plate", "user", "device"] as const).filter((k) => f[k]).length;

const hrefOf = (f: ErrorsFilters, page = 1) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v) q.set(k, v);
  if (page > 1) q.set("page", String(page));
  const t = q.toString();
  return t ? `/operations/erros?${t}` : "/operations/erros";
};
const without = (f: ErrorsFilters, keys: (keyof ErrorsFilters)[]) =>
  Object.fromEntries(Object.entries(f).filter(([k]) => !keys.includes(k as keyof ErrorsFilters))) as ErrorsFilters;
const loadHref = (e: ErrorRow) => (e.operation ? `/operations/${e.device.id}?op=${e.operation.id}` : null);
const plateOf = (e: ErrorRow) => (e.operation ? e.operation.realPlate || e.operation.plate : null);

export function ErrorsView({ data, filters, page, serverTime }: { data: OpsScanErrors; filters: ErrorsFilters; page: number; serverTime: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const go = (f: ErrorsFilters) => start(() => router.push(hrefOf(f)));
  const now = serverTime;
  const today = ymd(now);

  const period = periodOf(filters, now);
  const periodText = period === "custom" ? `de ${filters.from ? short(filters.from) : "…"} a ${filters.to ? short(filters.to) : "hoje"}` : PERIOD_TEXT[period];
  const typesTotal = data.types.reduce((n, t) => n + t.count, 0);
  const total = data.total;
  const sevs = sevList(filters.sev);
  const typeLabel = (k: string) => data.types.find((t) => t.type === k)?.message ?? k;
  const deviceName = (id: string) => data.devices.find((d) => d.id === id)?.name ?? "escolhido";

  // filtros aplicados viram chips removíveis
  const applied: { key: string; label: string; next: ErrorsFilters }[] = [];
  if (period !== "7")
    applied.push({ key: "period", label: period === "custom" ? `${filters.from ? short(filters.from) : "…"} a ${filters.to ? short(filters.to) : "hoje"}` : PERIODS.find((p) => p.value === period)!.label, next: without(filters, ["from", "to"]) });
  if (filters.type) applied.push({ key: "type", label: typeLabel(filters.type), next: without(filters, ["type"]) });
  for (const n of sevs)
    applied.push({ key: `sev-${n}`, label: `Gravidade ${SEV_LABEL[n].toLowerCase()}`, next: { ...filters, sev: sevs.filter((x) => x !== n).join(",") || undefined } });
  if (filters.user) applied.push({ key: "user", label: filters.user, next: without(filters, ["user"]) });
  if (filters.who) applied.push({ key: "who", label: `Colaborador “${filters.who}”`, next: without(filters, ["who"]) });
  if (filters.device) applied.push({ key: "device", label: `Coletor ${deviceName(filters.device)}`, next: without(filters, ["device"]) });
  if (filters.dev) applied.push({ key: "dev", label: `Coletor “${filters.dev.toUpperCase()}”`, next: without(filters, ["dev"]) });
  if (filters.plate) applied.push({ key: "plate", label: `Placa ${filters.plate.toUpperCase()}`, next: without(filters, ["plate"]) });
  const nActive = countFilters(filters, now);

  // ao vivo: um coletor registrou erro novo e a tela mostra hoje, na primeira página -> recarrega os dados
  const liveApplies = page === 1 && (!filters.to || filters.to >= today);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { status } = useOpsStream({
    card: (c, prev) => {
      if (!liveApplies || !c.operation) return;
      const before = prev?.operation?.id === c.operation.id ? prev.operation.scanErrors : 0;
      if (c.operation.scanErrors <= before) return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => router.refresh(), 1200);
    },
  });
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  // erros que chegaram depois da última vez que a lista foi desenhada ganham um destaque rápido
  const [seenTop, setSeenTop] = useState(() => data.errors[0]?.at ?? "");
  const [fresh, setFresh] = useState<string>("");
  const top = data.errors[0]?.at ?? "";
  if (top !== seenTop) {
    setSeenTop(top);
    setFresh(page === 1 && seenTop && top > seenTop ? seenTop : "");
  }
  const isFresh = (e: ErrorRow) => !!fresh && e.at > fresh;

  const live =
    !liveApplies ? null : status === "live" ? (
      <span className={s.live} role="status">
        <span className={s.liveDot} aria-hidden /> Novos erros em tempo real
      </span>
    ) : status === "ended" ? (
      <span className={s.live} role="alert">
        <Icon name="erro" size={16} className={s.liveBad} /> Sessão encerrada: recarregue a página
      </span>
    ) : (
      <span className={s.live} role="status">
        <Icon name="sincronizar" size={16} className={s.liveWarn} /> {status === "connecting" ? "Conectando…" : "Reconectando…"}
      </span>
    );

  const when = (iso: string) => (ymd(new Date(iso).getTime()) === today ? fmtTime(iso) : `${new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit" })} ${fmtTime(iso)}`);
  const subtitle = `${fmtN(typesTotal)} ${typesTotal === 1 ? "erro" : "erros"} ${periodText}`;
  const filtered = applied.some((a) => a.key !== "period");
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className={s.page}>
      <PageHeader
        title="Erros de bipagem"
        subtitle={subtitle}
        actions={
          <>
            {live}
            <Button variant="secondary" icon="filtro" onClick={() => setOpen(true)}>
              Filtros<FilterCount n={nActive} />
            </Button>
          </>
        }
        mobileActions={<Button variant="secondary" icon="filtro" iconOnly label={nActive ? `Filtros (${nActive} ativos)` : "Filtros"} onClick={() => setOpen(true)} />}
      />

      {/* celular: gravidade em atalhos, uma por vez */}
      <Chips className={s.quick} role="group" aria-label="Gravidade">
        <Chip pressed={sevs.length === 0} icon={sevs.length === 0 ? "check" : undefined} onClick={() => go(without(filters, ["sev"]))}>
          Todos
        </Chip>
        {LEVELS.map((n) => {
          const on = sevs.length === 1 && sevs[0] === n;
          return (
            <Chip key={n} pressed={on} onClick={() => go({ ...filters, sev: on ? undefined : String(n) })} aria-label={`Gravidade ${SEV_LABEL[n].toLowerCase()}`}>
              <span aria-hidden className={s.chipBars}>
                <SeverityBars level={n} />
              </span>
            </Chip>
          );
        })}
      </Chips>

      {data.types.length > 0 && (
        <section className={s.types} aria-labelledby="erros-tipos">
          <div className={s.sectionHead}>
            <h2 id="erros-tipos" className={s.h2}>
              Erros por tipo
            </h2>
            <p className={s.sectionSub}>Clique num tipo para filtrar o histórico</p>
          </div>
          <Table caption="Erros por tipo, do mais frequente para o menos" frameClassName={s.frame} className={s.typesTable}>
            <thead>
              <tr>
                <Th>Mensagem original do SSW</Th>
                <Th className={s.colSev}>Gravidade</Th>
                <Th num className={s.colCount}>
                  Ocorrências
                </Th>
                <Th className={s.colShare}>Sobre o total</Th>
                <Th num className={s.colLast}>
                  Última
                </Th>
              </tr>
            </thead>
            <tbody>
              {data.types.map((t) => (
                <TypeLine key={t.type ?? "?"} t={t} total={typesTotal} active={!!t.type && filters.type === t.type} href={hrefOf({ ...filters, type: filters.type === t.type ? undefined : (t.type ?? undefined) })} when={when} />
              ))}
            </tbody>
          </Table>
        </section>
      )}

      {applied.length > 0 && (
        <Chips className={s.applied} aria-label="Filtros aplicados">
          {applied.map((a) => (
            <Chip key={a.key} active icon="check" onRemove={() => go(a.next)} removeLabel={`Tirar o filtro ${a.label}`}>
              {a.label}
            </Chip>
          ))}
          <Button variant="tertiary" onClick={() => go({})}>
            Limpar
          </Button>
        </Chips>
      )}

      <section className={s.history} aria-labelledby="erros-historico">
        <div className={s.sectionHead}>
          <h2 id="erros-historico" className={s.h2}>
            Histórico de erros
          </h2>
          <p className={s.sectionSub}>
            {filtered ? `${fmtN(total)} de ${fmtN(typesTotal)} com esses filtros` : `${fmtN(total)} ${total === 1 ? "ocorrência" : "ocorrências"}`}, mais recentes primeiro
          </p>
        </div>

        {data.errors.length === 0 ? (
          <EmptyState
            icon={filtered ? "filtro" : "erros"}
            title={page > 1 && total > 0 ? "Esta página não existe mais" : filtered ? "Nenhum erro com esses filtros" : `Nenhum erro de bipagem ${periodText}`}
            action={
              page > 1 && total > 0 ? (
                <Button variant="secondary" onClick={() => go(filters)}>
                  Ir para a primeira página
                </Button>
              ) : filtered ? (
                <Button variant="secondary" onClick={() => go({ from: filters.from, to: filters.to })}>
                  Limpar filtros
                </Button>
              ) : undefined
            }
          >
            {page > 1 && total > 0 ? "Os erros mudaram desde que a página abriu." : filtered ? "Tire um filtro ou escolha outro período." : "Quando o SSW recusar uma bipagem, o erro aparece aqui."}
          </EmptyState>
        ) : (
          <>
            <Table caption="Histórico de erros de bipagem, mais recentes primeiro" busy={pending} frameClassName={s.frame}>
              <thead>
                <tr>
                  <Th className={s.colWhen}>Data e hora</Th>
                  <Th>Mensagem</Th>
                  <Th className={s.colSev}>Gravidade</Th>
                  <Th className={s.colCode}>Código bipado</Th>
                  <Th className={s.colUser}>Colaborador</Th>
                  <Th className={s.colPlate}>Carga</Th>
                  <Th className={s.colDevice}>Coletor</Th>
                </tr>
              </thead>
              <tbody>
                {data.errors.map((e, i) => (
                  <Tr key={`${e.at}-${i}`} className={isFresh(e) ? s.fresh : undefined}>
                    <Td mono className={s.nowrap}>
                      <span title={fmtClock(e.at)}>{when(e.at)}</span>
                    </Td>
                    <Td>
                      <span className={s.msg}>{e.message ?? "sem mensagem"}</span>
                      {e.shotId && (
                        <a href={`/scan-shots/${e.shotId}`} target="_blank" rel="noopener" className={s.shot}>
                          <Icon name="captura" size={14} /> Ver captura da tela
                        </a>
                      )}
                      {e.confirmed && <Confirmed c={e.confirmed} />}
                    </Td>
                    <Td>
                      <SeverityBars level={e.severity} />
                    </Td>
                    <Td mono className={`${s.colCode} ${s.nowrap}`}>
                      {e.code || "—"}
                    </Td>
                    <Td truncate className={s.colUser}>
                      {e.operation?.user ?? "—"}
                    </Td>
                    <Td className={s.colPlate}>
                      {loadHref(e) ? (
                        <Link href={loadHref(e)!} prefetch={false} className={s.link} aria-label={`Abrir a carga ${plateOf(e)}, ${e.operation!.fnLabel}`}>
                          {plateOf(e)}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </Td>
                    <Td className={s.colDevice}>
                      <Link href={`/devices/${e.device.id}`} prefetch={false} className={s.link} aria-label={`Abrir o coletor ${e.device.name}`}>
                        {e.device.name}
                      </Link>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>

            <p className={s.mobileCount}>
              {fmtN(total)} de {fmtN(typesTotal)} {typesTotal === 1 ? "erro" : "erros"} {periodText}
            </p>
            <ol className={s.cards} aria-label="Erros de bipagem, mais recentes primeiro" aria-busy={pending || undefined}>
              {data.errors.map((e, i) => (
                <li key={`${e.at}-${i}`} className={isFresh(e) ? `${s.card} ${s.fresh}` : s.card}>
                  <div className={s.cardHead}>
                    <span className={s.cardMsg}>{e.message ?? "sem mensagem"}</span>
                    <span className={s.cardWhen}>{when(e.at)}</span>
                  </div>
                  <SeverityBars level={e.severity} />
                  <span className={s.cardCode}>{e.code || "—"}</span>
                  <span className={s.cardUser}>{e.operation?.user ?? "—"}</span>
                  {e.shotId && (
                    <a href={`/scan-shots/${e.shotId}`} target="_blank" rel="noopener" className={s.shot}>
                      <Icon name="captura" size={14} /> Ver captura da tela
                    </a>
                  )}
                  {e.confirmed && <Confirmed c={e.confirmed} />}
                  <dl className={s.cardLinks}>
                    <div>
                      <dt>Placa</dt>
                      <dd>
                        {loadHref(e) ? (
                          <Link href={loadHref(e)!} prefetch={false} className={s.link}>
                            {plateOf(e)}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>Coletor</dt>
                      <dd>
                        <Link href={`/devices/${e.device.id}`} prefetch={false} className={s.link}>
                          {e.device.name}
                        </Link>
                      </dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ol>

            {pages > 1 && <Pagination className={s.pager} page={page} pageSize={PAGE_SIZE} total={total} href={(n) => hrefOf(filters, n)} label="Páginas do histórico de erros" />}
          </>
        )}
      </section>

      <FiltersPanel
        open={open}
        onOpenChange={setOpen}
        filters={filters}
        data={data}
        now={now}
        onApply={(f) => {
          setOpen(false);
          go(f);
        }}
      />
    </div>
  );
}

function TypeLine({ t, total, active, href, when }: { t: TypeRow; total: number; active: boolean; href: string; when: (iso: string) => string }) {
  const share = total ? (t.count / total) * 100 : 0;
  const pct = share > 0 && share < 1 ? "<1%" : `${Math.round(share)}%`;
  return (
    <Tr interactive selected={active}>
      <Td>
        <RowLink href={href} prefetch={false} scroll={false} aria-current={active ? "true" : undefined} aria-label={`${t.message ?? "sem mensagem"}: ${fmtN(t.count)} ${t.count === 1 ? "ocorrência" : "ocorrências"}. ${active ? "Tirar o filtro" : "Filtrar o histórico"}`}>
          <span className={s.typeMsg}>{t.message ?? "sem mensagem"}</span>
        </RowLink>
      </Td>
      <Td>
        <SeverityBars level={t.severity} />
      </Td>
      <Td num>{fmtN(t.count)}</Td>
      <Td className={s.colShare}>
        <span className={s.share}>
          <span className={s.shareTrack} aria-hidden>
            <span className={`${s.shareFill} ${s[`sev${t.severity}`]}`} style={{ width: `${Math.max(share, 0.5)}%` }} />
          </span>
          <span className={s.sharePct}>{pct}</span>
        </span>
      </Td>
      <Td num className={`${s.colLast} ${s.nowrap}`}>
        {t.lastAt ? when(t.lastAt) : "—"}
      </Td>
    </Tr>
  );
}

/** Painel de filtros (Proto-Erros): edita uma cópia e só aplica no "Aplicar". */
function FiltersPanel({
  open,
  onOpenChange,
  filters,
  data,
  now,
  onApply,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  filters: ErrorsFilters;
  data: OpsScanErrors;
  now: number;
  onApply: (f: ErrorsFilters) => void;
}) {
  const [f, setF] = useState<ErrorsFilters>(filters);
  // reabriu: começa do que está aplicado
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setF(filters);
  }
  const set = (k: keyof ErrorsFilters, v: string) => setF((x) => ({ ...x, [k]: v || undefined }));
  const period = periodOf(f, now);
  const sevs = sevList(f.sev);
  const toggle = (n: Sev) => set("sev", (sevs.includes(n) ? sevs.filter((x) => x !== n) : [...sevs, n]).sort().join(","));
  const today = ymd(now);
  // tipo escolhido que não aparece mais no resumo (outro período) continua na lista
  const types = f.type && !data.types.some((t) => t.type === f.type) ? [...data.types, { type: f.type, message: f.type, severity: 2 as Sev, count: 0, lastAt: "" }] : data.types;

  return (
    <FilterPanel
      open={open}
      onOpenChange={onOpenChange}
      count={countFilters(f, now)}
      onClear={() => setF({})}
      onApply={() => onApply(Object.fromEntries(Object.entries(f).filter(([, v]) => v)) as ErrorsFilters)}
    >
      <ChoiceGroup legend="Período">
        <Chips role="group" aria-label="Período rápido" className={s.periods}>
          {PERIODS.map((p) => (
            <Chip key={p.value} pressed={period === p.value} onClick={() => setF((x) => ({ ...x, from: undefined, to: undefined, ...rangeOf(p.value, now) }))}>
              {p.label}
            </Chip>
          ))}
        </Chips>
      </ChoiceGroup>
      <div className={s.dates}>
        <Field label="Data inicial">
          <DatePicker value={f.from ?? ""} onChange={(v) => set("from", v)} max={f.to || today} />
        </Field>
        <Field label="Data final">
          <DatePicker value={f.to ?? ""} onChange={(v) => set("to", v)} min={f.from} max={today} />
        </Field>
      </div>
      <Field label="Tipo de erro">
        <Select value={f.type ?? ""} onChange={(e) => set("type", e.target.value)}>
          <option value="">Todos os tipos</option>
          {types.map((t) =>
            t.type ? (
              <option key={t.type} value={t.type}>
                {t.message ?? t.type} ({fmtN(t.count)})
              </option>
            ) : null,
          )}
        </Select>
      </Field>
      <ChoiceGroup legend="Gravidade">
        {LEVELS.map((n) => (
          <Checkbox
            key={n}
            checked={sevs.includes(n)}
            onChange={() => toggle(n)}
            label={
              <span className={s.sevOption}>
                <span aria-hidden className={s.chipBars}>
                  <SeverityBars level={n} />
                </span>
                {SEV_LABEL[n]}
              </span>
            }
          />
        ))}
      </ChoiceGroup>
      <Field label="Colaborador">
        <SearchInput value={f.who ?? ""} onChange={(e) => set("who", e.target.value)} placeholder="Nome do colaborador" maxLength={80} />
      </Field>
      <Field label="Coletor">
        <SearchInput mono value={f.dev ?? ""} onChange={(e) => set("dev", e.target.value)} placeholder="Ex.: COL-0219" maxLength={60} />
      </Field>
      <Field label="Placa">
        <SearchInput mono value={f.plate ?? ""} onChange={(e) => set("plate", e.target.value)} placeholder="Ex.: QBX-4F21" maxLength={20} />
      </Field>
    </FilterPanel>
  );
}

/** Alerta confirmado no coletor ("Confirmar leitura"): quem estava logado e a hora. */
function Confirmed({ c }: { c: { at: string; by: string | null } }) {
  return (
    <span className={s.confirmed}>
      <Icon name="check" size={14} /> Leitura confirmada{c.by ? ` por ${c.by}` : ""} às {fmtClock(c.at)}
    </span>
  );
}
