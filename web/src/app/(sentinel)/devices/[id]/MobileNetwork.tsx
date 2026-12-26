"use client";

import { useEffect, useState, type ReactNode } from "react";
import { DetailRow, DetailSection, ProgressBar, SwapText } from "@/ds";
import type { DataUsage, DeviceDetail, Sim } from "@/lib/api";
import { dataSize } from "@/lib/format";
import { UsageDetails } from "./UsageDetails";
import { lineUsage, lineViews } from "./simLines";
import s from "./device.module.css";

const ROTATE_MS = 6000;

/**
 * Rede móvel (aba Geral, só celulares): número, operadora, consumo do mês (com barra quando a linha tem franquia) e
 * dados de hoje. Com dois chips, os campos alternam entre eles sozinhos (pausa com o mouse ou o foco em cima; clicar
 * num chip fixa nele). Número e franquia se editam na aba Identidade de "Editar configuração".
 */
export function MobileNetwork({
  device: d,
  sims,
  usage,
}: {
  device: DeviceDetail;
  sims: Sim[];
  usage: DataUsage | null;
}) {
  const lines = lineViews(d, sims);
  const multi = lines.length > 1;
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const i = idx % lines.length;

  useEffect(() => {
    if (!multi || paused || pinned) return;
    // quem pediu menos movimento troca de chip só clicando
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => setIdx((n) => n + 1), ROTATE_MS);
    return () => window.clearInterval(t);
  }, [multi, paused, pinned]);

  const l = lines[i];
  const used = lineUsage(usage, l.slot, lines.length);
  const hasUsage =
    !!usage && Array.isArray(usage.days) && usage.days.length > 0;
  const plan = l.planMb ? l.planMb * 1_048_576 : null;
  const number = l.number ?? l.simNumber;
  // com dois chips, só os valores trocam (swap do Animate UI); os rótulos ficam parados
  const k = l.slot;
  const v = (x: ReactNode) =>
    multi ? <SwapText swapKey={k}>{x}</SwapText> : x;
  return (
    <DetailSection
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      title={
        <span className={s.netTitle}>
          Rede móvel
          {multi && (
            <span className={s.simDots} role="group" aria-label="Chip mostrado">
              {lines.map((x, n) => (
                <button
                  key={x.slot}
                  type="button"
                  className={s.simDot}
                  aria-pressed={n === i}
                  aria-label={`Chip ${x.slot + 1}${x.carrier ? `, ${x.carrier}` : ""}`}
                  onClick={() => {
                    setIdx(n);
                    setPinned(true);
                  }}
                >
                  {x.slot + 1}
                </button>
              ))}
            </span>
          )}
        </span>
      }
    >
      <DetailRow label="Número de telefone" mono={!!number}>
        {v(number ?? <span className={s.muted}>Não informado</span>)}
      </DetailRow>
      <DetailRow label="Operadora">
        {v(
          sims.length === 0 ? (
            <span className={s.muted}>
              {d.info?.telephony ? "Sem chip" : "—"}
            </span>
          ) : (
            (l.carrier ?? <span className={s.muted}>Desconhecida</span>)
          ),
        )}
      </DetailRow>
      {used ? (
        <>
          <DetailRow
            label="Consumo de dados no mês"
            below={
              plan ? (
                // amarela a partir de 80% da franquia, vermelha no limite; o brilho passa ao aparecer e a cada chip
                <ProgressBar
                  size="sm"
                  shineKey={k}
                  ariaLabel="Consumo de dados no mês"
                  value={Math.min(used.month, plan)}
                  max={plan}
                  valueText={`${dataSize(used.month)} de ${dataSize(plan)}`}
                  tone={
                    used.month >= plan
                      ? "danger"
                      : used.month >= plan * 0.8
                        ? "warning"
                        : "primary"
                  }
                />
              ) : undefined
            }
          >
            {v(
              plan
                ? `${dataSize(used.month)} de ${dataSize(plan)}`
                : dataSize(used.month),
            )}
          </DetailRow>
          <DetailRow label="Dados hoje">
            <span className={s.inlineValue}>
              {v(dataSize(used.today))}
              <UsageDetails
                usage={usage!}
                lines={lines}
                initialSlot={multi ? l.slot : null}
              />
            </span>
          </DetailRow>
        </>
      ) : (
        <DetailRow label="Consumo de dados">
          {v(
            <span className={s.muted}>
              {hasUsage
                ? "Por chip, precisa do app 0.5.12"
                : "Precisa do app 0.5.11 e controle total"}
            </span>,
          )}
        </DetailRow>
      )}
    </DetailSection>
  );
}
