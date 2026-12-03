"use client";

import Link from "@/components/Link";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Building2, CircleCheck, Smartphone, SmartphoneNfc, Truck } from "lucide-react";
import { TriangleAlert } from "@/components/animate-ui/icons/triangle-alert";
import { Num } from "@/components/Num";
import { PageHeader } from "@/components/PageHeader";
import { FilterSheet } from "@/components/FilterSheet";
import { LabelSelect } from "@/components/LabelSelect";
import type { OpsCard } from "@/lib/api";
import { setClockOffset, useClockValue } from "@/lib/clock";
import { endLabel, fmtDuration, fmtTime, isOffline, STALE_AFTER_MS } from "@/lib/opsFormat";
import { useOpsStream } from "@/lib/useOpsStream";

/**
 * Sem atividade de bipagem há mais de 5 min com a carga aberta: "Parado". Atividade = aumento de lidos ou qualquer
 * código bipado (lastActivityAt); o contador do SSW sozinho atrasa e marcava "Parado" quem estava bipando.
 */
const IDLE_AFTER_MS = 5 * 60_000;

/** Situação do card (canvas "Acompanhamento"): Em operação, Parado, Logado (sem carga), Tela desligada; e sem sinal / livre. */
type Cat = "op" | "idle" | "logged" | "off" | "free";

function catOf(c: OpsCard, now: number): Cat {
  const op = c.operation;
  const screenOff = c.screen === "apagada" || c.screen === "desligado";
  if (screenOff || isOffline(c.lastSeenAt, now)) return c.user || op ? "off" : "free";
  if (op) return now - new Date(op.lastActivityAt ?? op.lastScanAt ?? op.startedAt).getTime() > IDLE_AFTER_MS ? "idle" : "op";
  return c.user ? "logged" : "free";
}

const CAT_LABEL: Record<Cat, string> = { op: "Em operação", idle: "Parado", logged: "Logado", off: "Tela desligada", free: "Livre" };
const CAT_TONE: Record<Cat, string> = { op: "ok", idle: "warn", logged: "blue", off: "off", free: "off" };

const CHIPS: { key: "all" | Cat; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "op", label: "Em operação" },
  { key: "idle", label: "Parados" },
  { key: "logged", label: "Logados sem carga" },
  { key: "off", label: "Tela desligada" },
];

type Order = "status" | "recent" | "name" | "progress";

const initials = (s: string) =>
  s
    .replace(/[^\p{L}\p{N} ._-]/gu, "")
    .split(/[\s._-]+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "?";

/** Cards ao vivo, um por colaborador logado (Todos = logados), com filtros por situação e unidade. */
export function OpsBoard({ initial, initialServerTime }: { initial: OpsCard[]; initialServerTime: number }) {
  const [cards, setCards] = useState<Record<string, OpsCard>>(() => Object.fromEntries(initial.map((c) => [c.deviceId, c])));
  const [chip, setChip] = useState<"all" | Cat>("all");
  const [unit, setUnit] = useState("");
  const [order, setOrder] = useState<Order>("recent");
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

  // Todos = colaboradores logados (sem os coletores livres e os sem sinal há muito tempo)
  const logged = useMemo(() => all.filter((c) => (c.user || c.operation) && !cats.get(c.deviceId)?.stale), [all, cats]);
  const counts = useMemo(() => {
    const n: Record<string, number> = { all: logged.length };
    for (const c of logged) {
      const k = cats.get(c.deviceId)?.cat ?? "free";
      n[k] = (n[k] ?? 0) + 1;
    }
    return n;
  }, [logged, cats]);
  const units = useMemo(() => [...new Set(logged.map((c) => c.branch).filter((b): b is string => !!b))].sort((a, b) => a.localeCompare(b, "pt-BR")), [logged]);

  const list = useMemo(() => {
    const rank: Record<Cat, number> = { op: 0, idle: 1, logged: 2, off: 3, free: 4 };
    const name = (c: OpsCard) => c.user ?? c.deviceName;
    const pct = (c: OpsCard) => (c.operation && c.operation.total.qty > 0 ? c.operation.read.qty / c.operation.total.qty : -1);
    // "Mais recente" = carga aberta por último primeiro. Início da carga não muda com o sinal de vida do coletor,
    // então os cards não trocam de lugar a cada poucos segundos; sem carga, vão para o fim em ordem de nome.
    const recent = (c: OpsCard) => (c.operation ? new Date(c.operation.startedAt).getTime() : 0);
    return logged
      .filter((c) => (chip === "all" || cats.get(c.deviceId)?.cat === chip) && (!unit || c.branch === unit))
      .sort((a, b) => {
        if (order === "name") return name(a).localeCompare(name(b), "pt-BR");
        if (order === "progress") return pct(b) - pct(a);
        if (order === "recent") return recent(b) - recent(a) || name(a).localeCompare(name(b), "pt-BR");
        const ra = rank[cats.get(a.deviceId)?.cat ?? "free"];
        const rb = rank[cats.get(b.deviceId)?.cat ?? "free"];
        return ra - rb || name(a).localeCompare(name(b), "pt-BR");
      });
  }, [logged, cats, chip, unit, order]);

  return (
    <div className="stack wide ops-page">
      <PageHeader
        title="Acompanhamento"
        mobileTitle="Ao vivo"
        aside={
          <>
            {status === "live" ? (
              <span className="badge ok">
                <span className="dot live-dot" /> Ao vivo
              </span>
            ) : status === "ended" ? (
              <span className="badge danger">
                <span className="dot" /> Sessão encerrada: recarregue a página
              </span>
            ) : (
              <span className="badge warn">
                <span className="dot" /> {status === "connecting" ? "Conectando…" : "Reconectando…"}
              </span>
            )}
            <span>
              {logged.length} {logged.length === 1 ? "colaborador logado" : "colaboradores logados"}
            </span>
          </>
        }
      />

      {/* celular: "Situação: Todos 24" e Filtros (unidade e ordem) na mesma linha (canvas "Mobile-acompanhamento") */}
      <div className="cargas-mobile-bar">
        <LabelSelect
          label="Situação"
          value={chip}
          options={CHIPS.map((c) => ({ value: c.key, label: c.label, count: counts[c.key] ?? 0 }))}
          onChange={(v) => setChip(v as "all" | Cat)}
        />
        <FilterSheet id="ops-filtros" count={(unit ? 1 : 0) + (order !== "recent" ? 1 : 0)} inline>
          <div className="ops-sheet-selects">
            <select value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="Unidade">
              <option value="">Unidade: Todas</option>
              {units.map((u) => (
                <option key={u} value={u}>
                  Unidade: {u}
                </option>
              ))}
            </select>
            <select value={order} onChange={(e) => setOrder(e.target.value as Order)} aria-label="Ordenar">
              <option value="status">Ordenar: Situação</option>
              <option value="recent">Ordenar: Mais recente</option>
              <option value="name">Ordenar: Nome</option>
              <option value="progress">Ordenar: Progresso</option>
            </select>
          </div>
        </FilterSheet>
      </div>

      <div className="ops-toolbar">
        <div className="chips chips-desktop" role="group" aria-label="Situação">
          {CHIPS.map((c) => (
            <button key={c.key} type="button" className={`chip${chip === c.key ? " on" : ""}`} aria-pressed={chip === c.key} onClick={() => setChip(c.key)}>
              {c.label} <span className="chip-n">{counts[c.key] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="ops-selects">
          <select value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="Unidade">
            <option value="">Unidade: Todas</option>
            {units.map((u) => (
              <option key={u} value={u}>
                Unidade: {u}
              </option>
            ))}
          </select>
          <select value={order} onChange={(e) => setOrder(e.target.value as Order)} aria-label="Ordenar">
            <option value="status">Ordenar: Situação</option>
            <option value="recent">Ordenar: Mais recente</option>
            <option value="name">Ordenar: Nome</option>
            <option value="progress">Ordenar: Progresso</option>
          </select>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="card muted">
          {all.length === 0 ? "Nenhum coletor enviou dados ainda. Os cards aparecem quando o app estiver lendo o SSW." : logged.length === 0 ? "Nenhum colaborador logado agora." : "Nenhum colaborador nessa situação."}
        </div>
      ) : (
        <div className="ops-grid">
          {list.map((c) => (
            <OpsCardView key={c.deviceId} c={c} cat={cats.get(c.deviceId)?.cat ?? "free"} serverNow={initialServerTime} />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Pulso na borda do card a cada bipagem: verde quando "lidos" sobe (700 ms), vermelho quando o SSW recusa um código
 * (1 s). Só opacidade, pela Web Animations API; não anima na abertura da página, quando a carga troca nem com
 * prefers-reduced-motion (aí só o texto muda).
 */
function useScanPulse(opId: string | null, read: number | null, errors: number | null) {
  const el = useRef<HTMLSpanElement>(null);
  const prev = useRef({ opId, read, errors });
  useEffect(() => {
    const p = prev.current;
    prev.current = { opId, read, errors };
    if (!opId || opId !== p.opId || !el.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const bad = errors !== null && p.errors !== null && errors > p.errors;
    const good = read !== null && p.read !== null && read > p.read;
    if (!bad && !good) return;
    el.current.classList.toggle("bad", bad);
    el.current.animate([{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 0 }], { duration: bad ? 1000 : 700, easing: "ease-out" });
  }, [opId, read, errors]);
  return el;
}

function Since({ iso, serverNow }: { iso: string; serverNow: number }) {
  return <>{useClockValue((now) => fmtDuration((now - new Date(iso).getTime()) / 1000), serverNow)}</>;
}

const OpsCardView = memo(function OpsCardView({ c, cat, serverNow }: { c: OpsCard; cat: Cat; serverNow: number }) {
  const op = c.operation;
  const pct = op && op.total.qty > 0 ? Math.min(100, (op.read.qty / op.total.qty) * 100) : 0;
  const pulse = useScanPulse(op?.id ?? null, op?.read.qty ?? null, op?.scanErrors ?? null);
  const screenOff = c.screen === "apagada" || c.screen === "desligado";
  const offline = useClockValue((now) => isOffline(c.lastSeenAt, now), serverNow);
  // ritmo: segundos por volume (tempo médio entre bipagens); parado não mostra número
  const secPerVol = op?.avgSecPerVolume ? Math.max(1, Math.round(op.avgSecPerVolume)) : null;
  const label = cat === "off" && offline && !screenOff ? "Sem sinal" : CAT_LABEL[cat];

  return (
    <Link href={`/operations/${c.deviceId}`} className={`card ops-card cat-${cat}`}>
      <span ref={pulse} className="ops-pulse" aria-hidden />
      <div className="ops-card-head">
        <span className="avatar" aria-hidden>
          {initials(c.user ?? c.deviceName)}
        </span>
        <span className="ops-who">
          <strong className="ops-user">{c.user ?? "Ninguém logado"}</strong>
          <span className="ops-fn-sub">{op ? op.fnLabel : "Sem função atribuída"}</span>
        </span>
        <span className={`badge ${CAT_TONE[cat]}`}>
          <span className="dot" /> {label}
        </span>
      </div>

      {op ? (
        <>
          <div className="ops-meta">
            <span>
              <Truck size={14} strokeWidth={1.75} aria-hidden /> <span className="mono">{op.realPlate || op.plate}</span>
            </span>
            {(c.branch || op.units.length > 0) && (
              <span>
                <Building2 size={14} strokeWidth={1.75} aria-hidden /> {c.branch ?? op.units.join(" · ")}
              </span>
            )}
            <span>
              <Smartphone size={14} strokeWidth={1.75} aria-hidden /> <span className="mono">{c.deviceName}</span>
            </span>
          </div>
          <div className="ops-main">
            <div className="ops-read">
              <Num value={op.read.qty} className="ops-read-n" />
              <span className="ops-read-of">
                / <Num value={op.total.qty} /> volumes
              </span>
            </div>
            <Num value={Math.round(pct)} suffix="%" className="ops-pct" />
          </div>
          <div className="ops-bar" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="volumes lidos">
            <span style={{ transform: `scaleX(${pct / 100})` }} />
          </div>
          <dl className="ops-facts">
            <div>
              <dt>Faltam</dt>
              <dd className={op.missing.qty > 0 ? "bad" : undefined}>
                <Num value={op.missing.qty} />
              </dd>
            </div>
            <div>
              <dt>Ritmo</dt>
              <dd>
                {cat === "idle" ? <span className="muted">parado</span> : secPerVol !== null ? <Num value={secPerVol} suffix=" s/vol" /> : <span className="muted">aguardando</span>}
              </dd>
            </div>
            <div>
              <dt>Término est.</dt>
              <dd>{op.etaAt && op.missing.qty > 0 && cat !== "idle" ? fmtTime(op.etaAt) : "—"}</dd>
            </div>
            <div>
              <dt>Na carga</dt>
              <dd>
                <Since iso={op.startedAt} serverNow={serverNow} />
              </dd>
            </div>
            <div className="span2">
              <dt>Valor da carga</dt>
              <dd>
                <Num value={op.total.value} decimals={2} prefix="R$ " />
              </dd>
            </div>
          </dl>
          {op.scanErrors > 0 ? (
            <p className="ops-last-error" title={op.lastError ? `${fmtTime(op.lastError.at)} · ${op.scanErrors} erros nesta carga` : undefined}>
              <TriangleAlert size={18} strokeWidth={1.75} /> {op.lastError?.message ?? `${op.scanErrors} códigos recusados`}
            </p>
          ) : (
            <p className="ops-no-error">
              <CircleCheck size={18} strokeWidth={1.75} aria-hidden /> Sem erros nesta carga
            </p>
          )}
        </>
      ) : (
        <>
          <div className="ops-empty">
            <span className="quick-ico" aria-hidden>
              {screenOff ? <SmartphoneNfc size={22} strokeWidth={1.75} /> : <Smartphone size={22} strokeWidth={1.75} />}
            </span>
            <strong>Sem carga aberta</strong>
            <span className="muted">
              {screenOff ? "Tela apagada" : "Tela acesa"}
              {c.lastEnded ? ` · ${c.lastEnded.fnLabel} encerrada às ${fmtTime(c.lastEnded.endedAt)} (${endLabel(c.lastEnded.endReason, c.lastEnded.endDetail)})` : ""}
            </span>
          </div>
          <div className="ops-meta">
            {c.branch && (
              <span>
                <Building2 size={14} strokeWidth={1.75} aria-hidden /> {c.branch}
              </span>
            )}
            <span>
              <Smartphone size={14} strokeWidth={1.75} aria-hidden /> <span className="mono">{c.deviceName}</span>
            </span>
          </div>
        </>
      )}
    </Link>
  );
});
