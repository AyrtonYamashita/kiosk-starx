"use client";

import clsx from "clsx";
import Link from "next/link";
import { memo, useEffect, useRef } from "react";
import { Avatar, Badge, Icon, ProgressBar, type Tone } from "@/ds";
import type { OpsCard } from "@/lib/api";
import { useClockValue } from "@/lib/clock";
import { endLabel, fmtAgo, fmtClock, fmtDuration, fmtTime, isOffline } from "@/lib/opsFormat";
import { BAND_MS, BANDS, lastHour, perMinute, type Cat } from "./live-model";
import s from "./live.module.css";

const LABEL: Record<Cat, string> = { op: "Em operação", idle: "Parado", logged: "Logado, tela acesa", off: "Tela desligada", free: "Livre" };
const TONE: Record<Cat, Tone> = { op: "success", idle: "warning", logged: "info", off: "neutral", free: "neutral" };

/**
 * Pulso na borda do card a cada bipagem: verde quando "lidos" sobe, vermelho quando o SSW recusa um código. Só
 * opacidade; não anima na abertura da página, quando a carga troca nem com movimento reduzido.
 */
function useScanPulse(opId: string | null, read: number | null, errors: number | null) {
  const el = useRef<HTMLSpanElement>(null);
  const prev = useRef({ opId, read, errors });
  useEffect(() => {
    const p = prev.current;
    prev.current = { opId, read, errors };
    if (!opId || opId !== p.opId || !el.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduced") return;
    const bad = errors !== null && p.errors !== null && errors > p.errors;
    const good = read !== null && p.read !== null && read > p.read;
    if (!bad && !good) return;
    el.current.dataset.tone = bad ? "bad" : "good";
    el.current.animate([{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 0 }], { duration: bad ? 1000 : 700, easing: "ease-out" });
  }, [opId, read, errors]);
  return el;
}

function Clock({ compute, serverNow }: { compute: (now: number) => string; serverNow: number }) {
  return <>{useClockValue(compute, serverNow)}</>;
}

/**
 * Última hora em faixas de 5 min (−60 min até agora): altura pelo volume lido na faixa. Faixa sem bipagem depois do último
 * bipe, num card parado, vira uma barra baixa hachurada em âmbar (o tempo sem bipar); nos outros, um traço na linha de base.
 */
function Bars({ card, idle, off, serverNow }: { card: NonNullable<OpsCard["operation"]>; idle: boolean; off: boolean; serverNow: number }) {
  const key = useClockValue((now) => `${Math.floor(now / BAND_MS)}|${lastHour(card.recentScans, now).join(",")}`, serverNow);
  const [bandKey, list] = key.split("|");
  const counts = list.split(",").map(Number);
  const first = (Number(bandKey) - (BANDS - 1)) * BAND_MS;
  const max = Math.max(4, ...counts);
  // hachura só no tempo sem bipar: faixas que terminam depois do último bipe
  const last = card.lastScanAt ? new Date(card.lastScanAt).getTime() : null;
  const total = counts.reduce((a, b) => a + b, 0);
  const vol = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "volume" : "volumes"}`;
  return (
    <div className={s.spark}>
      <span className={s.label}>Última hora, a cada 5 min</span>
      <div className={clsx(s.bars, off && s.barsOff)} role="img" aria-label={`${vol(total)} na última hora`}>
        {counts.map((n, i) => {
          const from = first + i * BAND_MS;
          const tip = `${fmtTime(new Date(from).toISOString())} a ${fmtTime(new Date(from + BAND_MS).toISOString())}: ${vol(n)}`;
          return <span key={i} className={n ? s.bar : idle && last !== null && from + BAND_MS > last ? s.still : s.gap} style={n ? { height: `${Math.max(12, (n / max) * 100)}%` } : undefined} data-tip={tip} />;
        })}
      </div>
      <span className={s.axis} aria-hidden="true">
        <span>−60 min</span>
        <span>agora</span>
      </span>
    </div>
  );
}

export const LiveCard = memo(function LiveCard({ c, cat, serverNow }: { c: OpsCard; cat: Cat; serverNow: number }) {
  const op = c.operation;
  const pulse = useScanPulse(op?.id ?? null, op?.read.qty ?? null, op?.scanErrors ?? null);
  const screenOff = c.screen === "apagada" || c.screen === "desligado";
  const offline = useClockValue((now) => isOffline(c.lastSeenAt, now), serverNow);
  const label = cat === "off" && offline && !screenOff ? "Sem sinal" : LABEL[cat];
  const idle = cat === "idle";
  // parado ou sem sinal: sem ritmo nem previsão (o número da última hora enganaria)
  const working = cat === "op";
  const rate = working ? perMinute(op?.avgSecPerVolume ?? null) : null;
  const eta = op && op.etaAt && op.missing.qty > 0 && working ? op.etaAt : null;
  const where = op ? [`Carga ${op.realPlate || op.plate}`, c.branch ?? (op.units.length ? op.units.join(" · ") : null)].filter(Boolean).join(" · ") : null;

  return (
    <Link href={`/operations/${c.deviceId}`} className={s.card} aria-label={`${c.user ?? "Ninguém logado"}, ${label}. Abrir detalhe`}>
      <span ref={pulse} className={s.pulse} aria-hidden="true" />
      <div className={s.head}>
        <Avatar name={c.user ?? c.deviceName} />
        <span className={s.who}>
          <strong className={s.name}>{c.user ?? "Ninguém logado"}</strong>
          <span className={s.device}>{c.deviceName}</span>
        </span>
        <Badge tone={TONE[cat]} icon={cat === "off" ? "ponto" : undefined}>
          {label}
        </Badge>
      </div>

      {op ? (
        <>
          <div className={s.fn}>
            <Icon name="cargas" size={18} className={s.fnIcon} />
            <span className={s.fnText}>
              <span className={s.fnLabel}>{op.fnLabel}</span>
              {where && <span className={s.where}>{where}</span>}
            </span>
            <span className={s.since} title="Tempo na carga">
              <Icon name="relogio" size={16} />
              <span className="sr-only">Na carga há </span>
              <Clock compute={(now) => fmtDuration((now - new Date(op.startedAt).getTime()) / 1000)} serverNow={serverNow} />
            </span>
          </div>

          <ProgressBar
            size="sm"
            value={op.read.qty}
            max={Math.max(1, op.total.qty)}
            tone={idle ? "warning" : "primary"}
            label={
              <>
                Bipados <strong className={s.strong}>{op.read.qty.toLocaleString("pt-BR")}</strong> de {op.total.qty.toLocaleString("pt-BR")} vol
              </>
            }
            ariaLabel="Volumes bipados"
          />

          {idle && op.lastScanAt && (
            <p className={s.stillLine}>
              <span className={s.stillAgo}>
                <Icon name="alerta" size={16} />
                <Clock compute={(now) => `Sem bipar há ${fmtDuration(Math.max(0, now - new Date(op.lastScanAt!).getTime()) / 1000)}`} serverNow={serverNow} />
              </span>
              <span className={s.stillLast}>Último bipe às {fmtClock(op.lastScanAt)}</span>
            </p>
          )}

          <div className={s.metrics}>
            <div className={s.metric}>
              <span className={s.label}>Ritmo</span>
              <span className={s.big}>
                {rate ? <span className={s.bigNum}>{rate}</span> : <span className={s.dash} aria-label="sem ritmo" />}
                <span className={s.small}>vol/min</span>
              </span>
            </div>
            <Bars card={op} idle={idle} off={!working && !idle} serverNow={serverNow} />
            <div className={clsx(s.metric, s.end)}>
              <span className={s.label}>Término</span>
              {eta ? (
                <>
                  <span className={s.bigNum}>{fmtTime(eta)}</span>
                  <span className={s.small}>
                    <Clock compute={(now) => (new Date(eta).getTime() - now > 30_000 ? `em ${fmtDuration((new Date(eta).getTime() - now) / 1000)}` : "a qualquer momento")} serverNow={serverNow} />
                  </span>
                </>
              ) : (
                <>
                  <span className={s.bigNum} aria-hidden="true">
                    —
                  </span>
                  <span className={s.small}>{op.missing.qty === 0 && op.total.qty > 0 ? "tudo bipado" : "indefinido"}</span>
                </>
              )}
            </div>
          </div>

          {op.scanErrors > 0 && (
            <p className={s.error}>
              <Icon name="alerta" size={16} className={s.errorIcon} />
              <span className={s.errorLabel}>Último erro</span>
              <span className={s.errorMsg}>{op.lastError?.message ?? `${op.scanErrors} códigos recusados`}</span>
              {op.lastError && (
                <span className={s.errorAgo}>
                  <Clock compute={(now) => fmtAgo(op.lastError!.at, now)} serverNow={serverNow} />
                </span>
              )}
            </p>
          )}
        </>
      ) : (
        <>
          <p className={s.fn}>
            <Icon name="cargas" size={18} className={s.fnIconMuted} />
            <span className={s.noFn}>Sem função atribuída</span>
          </p>
          <p className={s.note}>
            {screenOff ? "Autenticado, com a tela apagada." : offline ? "Sem sinal do coletor." : "Autenticado, sem operação em andamento."}
            {c.lastEnded && (
              <span className={s.ended}>
                {c.lastEnded.fnLabel} encerrada às {fmtTime(c.lastEnded.endedAt)} ({endLabel(c.lastEnded.endReason, c.lastEnded.endDetail)}).
              </span>
            )}
          </p>
        </>
      )}
    </Link>
  );
});
