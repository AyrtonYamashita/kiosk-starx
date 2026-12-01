"use client";

import { Toggle } from "@/components/Toggle";
import Link from "next/link";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { AnimateIcon } from "@animate-ui/react/icons";
import { ScanBarcode } from "@/components/animate-ui/icons/scan-barcode";
import { CircleDot, CirclePause, MonitorOff, UserRound, WifiOff } from "lucide-react";
import { Num } from "@/components/Num";
import type { OpsCard } from "@/lib/api";
import { setClockOffset, useClockValue } from "@/lib/clock";
import { endLabel, fmtAgo, fmtDuration, fmtTime, isOffline, SCREEN_LABEL, STALE_AFTER_MS } from "@/lib/opsFormat";
import { useOpsStream } from "@/lib/useOpsStream";

/** Cards ao vivo, um por coletor: em operação primeiro, depois logados, depois o resto. */
export function OpsBoard({ initial, initialServerTime }: { initial: OpsCard[]; initialServerTime: number }) {
  const [cards, setCards] = useState<Record<string, OpsCard>>(() => Object.fromEntries(initial.map((c) => [c.deviceId, c])));
  const [onlyLogged, setOnlyLogged] = useState(true);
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
  // só redesenha a lista quando algum coletor entra ou sai do "sem sinal"
  // redesenha só quando algum coletor entra ou sai do "sem sinal" (e do sem sinal há mais de 15 min)
  const offlineKey = useClockValue(
    (now) =>
      all
        .filter((c) => isOffline(c.lastSeenAt, now))
        .map((c) => `${c.deviceId}${c.lastSeenAt && now - new Date(c.lastSeenAt).getTime() > STALE_AFTER_MS ? "!" : ""}`)
        .sort()
        .join(","),
    initialServerTime,
  );

  const list = useMemo(() => {
    const keys = offlineKey ? offlineKey.split(",") : [];
    const offline = new Set(keys.map((k) => k.replace("!", "")));
    const stale = new Set(keys.filter((k) => k.endsWith("!")).map((k) => k.slice(0, -1)));
    const rank = (c: OpsCard) => (offline.has(c.deviceId) ? 3 : c.operation ? 0 : c.user ? 1 : 2);
    return all
      .filter((c) => !onlyLogged || ((c.user || c.operation) && !stale.has(c.deviceId)))
      .sort((a, b) => rank(a) - rank(b) || (a.user ?? a.deviceName).localeCompare(b.user ?? b.deviceName, "pt-BR"));
  }, [all, offlineKey, onlyLogged]);

  return (
    <div className="stack wide ops-page">
      <header className="ops-head">
        <div className="row" style={{ gap: 10 }}>
          <h1 style={{ margin: 0 }}>Acompanhamento</h1>
          {status === "live" ? (
            <span className="badge ok">
              <span className="dot live-dot" /> ao vivo
            </span>
          ) : status === "ended" ? (
            <span className="badge danger">
              <span className="dot" /> sessão encerrada: recarregue a página
            </span>
          ) : (
            <span className="badge warn">
              <span className="dot" /> {status === "connecting" ? "conectando…" : "reconectando…"}
            </span>
          )}
        </div>
        <div className="ops-tools">
          <label className="check-label small">
            <Toggle checked={onlyLogged} onCheckedChange={setOnlyLogged} />
            só com colaborador
          </label>
          <AnimateIcon animateOnHover animateOnTap asChild>
            <Link href="/operations/codigo" className="link-button small icon-link">
              <ScanBarcode size={18} strokeWidth={1.75} aria-hidden />
              Consultar código de barras
            </Link>
          </AnimateIcon>
          <Link href="/operations/erros" className="link-button small">
            Erros de bipagem
          </Link>
        </div>
      </header>

      {list.length === 0 ? (
        <div className="card muted">
          {all.length === 0 ? "Nenhum coletor enviou dados ainda. Os cards aparecem quando o app estiver lendo o SSW." : "Nenhum colaborador logado agora."}
        </div>
      ) : (
        <div className="ops-grid">
          {list.map((c) => (
            <OpsCardView key={c.deviceId} c={c} serverNow={initialServerTime} />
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

/** Sem bipar há mais de 5 min com a carga aberta: "Parado". */
const IDLE_AFTER_MS = 5 * 60_000;
function useIdle(since: string | null, serverNow: number) {
  return useClockValue((now) => (since ? now - new Date(since).getTime() > IDLE_AFTER_MS : false), serverNow);
}

/** "sem sinal há X" e o estado do card: redesenha só quando o texto muda. */
function useOffline(lastSeenAt: string | null, serverNow: number) {
  return useClockValue((now) => (isOffline(lastSeenAt, now) ? fmtAgo(lastSeenAt, now) : null), serverNow);
}

function Since({ iso, serverNow }: { iso: string; serverNow: number }) {
  return <>{useClockValue((now) => fmtDuration((now - new Date(iso).getTime()) / 1000), serverNow)}</>;
}

function Eta({ etaAt, serverNow }: { etaAt: string; serverNow: number }) {
  const left = useClockValue((now) => {
    const s = (new Date(etaAt).getTime() - now) / 1000;
    return s > 0 ? `faltam ${fmtDuration(s)}` : "atrasado";
  }, serverNow);
  return (
    <>
      ~{fmtTime(etaAt)} <span className={left === "atrasado" ? "bad" : "muted"}>({left})</span>
    </>
  );
}

const OpsCardView = memo(function OpsCardView({ c, serverNow }: { c: OpsCard; serverNow: number }) {
  const offlineFor = useOffline(c.lastSeenAt, serverNow);
  const op = c.operation;
  const pct = op && op.total.qty > 0 ? Math.min(100, (op.read.qty / op.total.qty) * 100) : 0;
  const pulse = useScanPulse(op?.id ?? null, op?.read.qty ?? null, op?.scanErrors ?? null);
  const idle = useIdle(op ? (op.lastScanAt ?? op.startedAt) : null, serverNow);
  const screenOff = c.screen === "apagada" || c.screen === "desligado";
  // ritmo: volumes por hora a partir do tempo médio por volume
  const perHour = op?.avgSecPerVolume ? Math.round(3600 / op.avgSecPerVolume) : null;

  return (
    <Link href={`/operations/${c.deviceId}`} className={`card ops-card${offlineFor ? " offline" : ""}`}>
      <span ref={pulse} className="ops-pulse" aria-hidden />
      <div className="ops-card-head">
        <span className="ops-who">
          <strong className="ops-user">{c.user ?? "Ninguém logado"}</strong>
          <span className="ops-fn-sub">{op ? op.fnLabel : c.user ? "Sem função atribuída" : "Coletor livre"}</span>
        </span>
        {offlineFor ? (
          screenOff ? (
            <span className="state off">
              <MonitorOff size={16} strokeWidth={2} aria-hidden /> Tela desligada
            </span>
          ) : (
            <span className="state off">
              <WifiOff size={16} strokeWidth={2} aria-hidden /> Sem sinal {offlineFor}
            </span>
          )
        ) : op ? (
          idle ? (
            <span className="state warn">
              <CirclePause size={16} strokeWidth={2} aria-hidden /> Parado
            </span>
          ) : (
            <span className="state good">
              <CircleDot size={16} strokeWidth={2} aria-hidden /> Em operação
            </span>
          )
        ) : c.user ? (
          screenOff ? (
            <span className="state off">
              <MonitorOff size={16} strokeWidth={2} aria-hidden /> Tela desligada
            </span>
          ) : (
            <span className="state info">
              <UserRound size={16} strokeWidth={2} aria-hidden /> Logado
            </span>
          )
        ) : (
          <span className="state off">Livre</span>
        )}
      </div>

      {op ? (
        <>
          <div className="ops-fn">
            <span className="ops-plate mono">{op.realPlate || op.plate}</span>
            {op.units.length > 0 && <span>{op.units.join(" · ")}</span>}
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
              <dd>{perHour !== null ? <Num value={perHour} suffix=" vol/h" /> : <span className="muted">aguardando</span>}</dd>
            </div>
            <div>
              <dt>Valor</dt>
              <dd>
                <Num value={op.total.value} decimals={2} prefix="R$ " />
              </dd>
            </div>
            <div>
              <dt>Término</dt>
              <dd>{op.etaAt && op.missing.qty > 0 ? <Eta etaAt={op.etaAt} serverNow={serverNow} /> : <span className="muted">—</span>}</dd>
            </div>
          </dl>
          {op.scanErrors > 0 && (
            <div className="ops-error small" title={op.lastError?.message ?? undefined}>
              <span className="state bad">
                {op.scanErrors} {op.scanErrors === 1 ? "erro" : "erros"}
              </span>
              {op.lastError && (
                <span className="ops-error-text">
                  {fmtTime(op.lastError.at)} · {op.lastError.message ?? "código recusado"}
                </span>
              )}
            </div>
          )}
        </>
      ) : c.lastEnded ? (
        <p className="ops-idle">
          {c.lastEnded.fnLabel} <span className="mono">{c.lastEnded.plate}</span> encerrada às {fmtTime(c.lastEnded.endedAt)}:{" "}
          <strong>{endLabel(c.lastEnded.endReason, c.lastEnded.endDetail)}</strong>
        </p>
      ) : (
        <p className="ops-idle">
          {c.user ? (
            <>
              Logado, sem carga aberta ({SCREEN_LABEL[c.screen ?? ""] ?? "tela desconhecida"})
            </>
          ) : (
            <>Coletor sem colaborador no SSW</>
          )}
        </p>
      )}

      <div className="ops-foot small muted">
        <span className="mono">{c.deviceName}</span>
        {c.branch && <span>· {c.branch}</span>}
        {op && (
          <span>
            · carga há <Since iso={op.startedAt} serverNow={serverNow} />
          </span>
        )}
      </div>
    </Link>
  );
});
