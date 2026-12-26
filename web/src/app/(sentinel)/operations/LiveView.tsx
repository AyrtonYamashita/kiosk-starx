"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Checkbox, ChoiceGroup, Chip, Chips, EmptyState, Field, Icon, PageHeader, SearchInput, Select } from "@/ds";
import type { OpsCard } from "@/lib/api";
import { setClockOffset, useClockValue } from "@/lib/clock";
import { STALE_AFTER_MS } from "@/lib/opsFormat";
import { useOpsStream } from "@/lib/useOpsStream";
import { LiveCard } from "./LiveCard";
import { FilterCount, FilterPanel } from "../FilterPanel";
import { catOf, countFilters, FILTERS, FUNCTIONS, matches, NO_FILTERS, personName, type Cat, type LiveFilters } from "./live-model";
import s from "./live.module.css";

/** Ao vivo (Proto-AoVivo): um card por colaborador logado, atualizado pelo canal ao vivo, com filtros por situação. */
export function LiveView({ initial, initialServerTime }: { initial: OpsCard[]; initialServerTime: number }) {
  const [cards, setCards] = useState<Record<string, OpsCard>>(() => Object.fromEntries(initial.map((c) => [c.deviceId, c])));
  // filtros aplicados e o rascunho do painel (só vale no "Aplicar")
  const [f, setF] = useState<LiveFilters>(NO_FILTERS);
  const [draft, setDraft] = useState<LiveFilters>(NO_FILTERS);
  const [filters, setFiltersOpen] = useState(false);
  const openFilters = () => {
    setDraft(f);
    setFiltersOpen(true);
  };
  const unit = f.unit;
  const setUnit = (u: string) => setF((x) => ({ ...x, unit: u }));
  const toggleCat = (c: Cat) => setF((x) => ({ ...x, cats: x.cats.includes(c) ? x.cats.filter((y) => y !== c) : [...x.cats, c] }));
  const { status, offsetMs } = useOpsStream({
    snapshot: (list) => setCards(Object.fromEntries(list.map((c) => [c.deviceId, c]))),
    card: (c) => setCards((prev) => ({ ...prev, [c.deviceId]: c })),
    removed: (id) =>
      setCards((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      }),
  });
  useEffect(() => {
    if (offsetMs !== null) setClockOffset(offsetMs);
  }, [offsetMs]);

  const all = useMemo(() => Object.values(cards), [cards]);
  // situação de cada coletor (muda com o relógio: parado, sem sinal); redesenha só quando alguma muda
  const catKey = useClockValue(
    (now) =>
      all
        .map((c) => `${c.deviceId}=${catOf(c, now)}${c.lastSeenAt && now - new Date(c.lastSeenAt).getTime() > STALE_AFTER_MS ? "!" : ""}`)
        .sort()
        .join(","),
    initialServerTime,
  );
  const cats = useMemo(() => {
    const m = new Map<string, { cat: Cat; stale: boolean }>();
    for (const part of catKey ? catKey.split(",") : []) {
      const [id, v] = part.split("=");
      m.set(id, { cat: v.replace("!", "") as Cat, stale: v.endsWith("!") });
    }
    return m;
  }, [catKey]);
  const catFor = useCallback((c: OpsCard): Cat => cats.get(c.deviceId)?.cat ?? "free", [cats]);

  // logados = com usuário ou carga, sem os sem sinal há muito tempo
  const logged = useMemo(() => all.filter((c) => (c.user || c.operation) && !cats.get(c.deviceId)?.stale), [all, cats]);
  const units = useMemo(() => [...new Set(logged.map((c) => c.branch).filter((b): b is string => !!b))].sort((a, b) => a.localeCompare(b, "pt-BR")), [logged]);
  const inUnit = useMemo(() => logged.filter((c) => !unit || c.branch === unit), [logged, unit]);
  const counts = useMemo(() => {
    const n: Partial<Record<Cat, number>> = {};
    for (const c of inUnit) n[catFor(c)] = (n[catFor(c)] ?? 0) + 1;
    return n;
  }, [inUnit, catFor]);

  const byName = (a: OpsCard, b: OpsCard) => personName(a).localeCompare(personName(b), "pt-BR");
  // carga aberta por último primeiro: o início não muda com o sinal de vida, então os cards não trocam de lugar
  const recent = (c: OpsCard) => (c.operation ? new Date(c.operation.startedAt).getTime() : 0);
  const list = useMemo(
    () => logged.filter((c) => matches(c, catFor(c), f)).sort((a, b) => recent(b) - recent(a) || byName(a, b)),
    [logged, catFor, f],
  );
  // quantos o rascunho do painel mostraria ("Ver N colaboradores" no celular)
  const draftCount = useMemo(() => logged.filter((c) => matches(c, catFor(c), draft)).length, [logged, catFor, draft]);
  const toggleIn = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const active = countFilters(f);
  const unitSelect = (
    <Select value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="Unidade" icon="empresa">
      <option value="">Todas as unidades</option>
      {units.map((u) => (
        <option key={u} value={u}>
          {u}
        </option>
      ))}
    </Select>
  );

  const live =
    status === "live" ? (
      <span className={s.live} role="status">
        <Icon name="sucesso" size={16} className={s.liveOk} /> Atualizando em tempo real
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

  return (
    <div className={s.page}>
      <PageHeader
        title="Ao vivo"
        subtitle={`${logged.length} ${logged.length === 1 ? "colaborador logado" : "colaboradores logados"}`}
        actions={
          <>
            {units.length > 0 && <div className={s.unitSelect}>{unitSelect}</div>}
            <Button variant="secondary" icon="filtro" onClick={openFilters}>
              Filtros<FilterCount n={active} />
            </Button>
          </>
        }
        mobileActions={<Button variant="secondary" icon="filtro" iconOnly label={active ? `Filtros (${active} ativos)` : "Filtros"} onClick={openFilters} />}
      />

      <div className={s.toolbar}>
        <Chips role="group" aria-label="Situação" className={s.chips}>
          <Chip className={s.allChip} pressed={!f.cats.length} icon={!f.cats.length ? "check" : undefined} onClick={() => setF((x) => ({ ...x, cats: [] }))}>
            Todos
          </Chip>
          {FILTERS.map((x) => (
            <Chip key={x.key} pressed={f.cats.includes(x.key)} icon={f.cats.includes(x.key) ? "check" : undefined} onClick={() => toggleCat(x.key)}>
              {x.label}
              <span className={s.chipCount}>{counts[x.key] ?? 0}</span>
            </Chip>
          ))}
        </Chips>
        <span className={s.liveDesktop}>{live}</span>
      </div>
      <p className={s.mobileCount}>
        {logged.length} {logged.length === 1 ? "colaborador logado" : "colaboradores logados"}
        {status !== "live" && <> · {live}</>}
      </p>

      {list.length === 0 ? (
        <EmptyState icon={all.length === 0 ? "dispositivos" : "colaboradores"} title={all.length === 0 ? "Nenhum coletor enviou dados ainda" : logged.length === 0 ? "Ninguém logado agora" : "Ninguém nessa situação"}>
          {all.length === 0
            ? "Os cards aparecem quando o app estiver lendo o SSW nos coletores."
            : logged.length === 0
              ? "Quando alguém entrar no SSW em um coletor, o card aparece aqui."
              : "Troque o filtro de situação ou de unidade."}
        </EmptyState>
      ) : (
        <div className={s.grid}>
          {list.map((c) => (
            <LiveCard key={c.deviceId} c={c} cat={catFor(c)} serverNow={initialServerTime} />
          ))}
        </div>
      )}

      <FilterPanel
        open={filters}
        onOpenChange={setFiltersOpen}
        count={countFilters(draft)}
        onClear={() => setDraft(NO_FILTERS)}
        onApply={() => {
          setF(draft);
          setFiltersOpen(false);
        }}
        mobileApplyLabel={`Ver ${draftCount === 1 ? "1 colaborador" : `${draftCount} colaboradores`}`}
      >
        <Field label="Unidade">
          <Select value={draft.unit} onChange={(e) => setDraft((x) => ({ ...x, unit: e.target.value }))}>
            <option value="">Todas as unidades</option>
            {units.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </Select>
        </Field>
        <ChoiceGroup legend="Estado">
          {FILTERS.map((x) => (
            <Checkbox key={x.key} label={x.label} checked={draft.cats.includes(x.key)} onChange={() => setDraft((d) => ({ ...d, cats: toggleIn(d.cats, x.key) }))} />
          ))}
        </ChoiceGroup>
        <ChoiceGroup legend="Função">
          {FUNCTIONS.map((x) => (
            <Checkbox key={x.value} label={x.label} checked={draft.fns.includes(x.value)} onChange={() => setDraft((d) => ({ ...d, fns: toggleIn(d.fns, x.value) }))} />
          ))}
        </ChoiceGroup>
        <Field label="Colaborador">
          <SearchInput value={draft.who} onChange={(e) => setDraft((x) => ({ ...x, who: e.target.value }))} placeholder="Nome do colaborador" maxLength={80} />
        </Field>
      </FilterPanel>
    </div>
  );
}
