"use client";

import { useState, type KeyboardEvent } from "react";
import type { DataUsage } from "@/lib/api";
import { dataSize } from "@/lib/format";

const W = 408;
const H = 112;
const PAD = { top: 8, right: 0, bottom: 18, left: 0 };
const dayLabel = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const weekday = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "short", timeZone: "UTC" }).replace(".", "");

/**
 * Consumo de dados do aparelho (app 0.5.11+, com controle total): hoje e no mês, separados em dados móveis e Wi-Fi;
 * barras empilhadas dos últimos 31 dias (passar o mouse, tocar ou usar as setas mostra o dia) e os apps que mais
 * gastaram no mês. Cores das séries em --series-mobile e --series-wifi (validadas para daltonismo, claro e escuro).
 */
export function DeviceUsage({ usage, updatedLabel }: { usage: DataUsage | null; updatedLabel: string }) {
  const [hover, setHover] = useState<number | null>(null);
  if (!usage || !Array.isArray(usage.days) || !usage.days.length) {
    return <p className="device-empty">O consumo aparece com o app 0.5.11 ou mais novo, no aparelho com controle total.</p>;
  }
  const days = usage.days;
  const today = days[days.length - 1];
  const monthKey = usage.today.slice(0, 7);
  const month = days.filter((d) => d.d.startsWith(monthKey)).reduce((a, d) => ({ m: a.m + d.m, w: a.w + d.w }), { m: 0, w: 0 });
  const peak = Math.max(1, ...days.map((d) => d.m + d.w));
  const innerH = H - PAD.top - PAD.bottom;
  const slot = (W - PAD.left - PAD.right) / days.length;
  const barW = Math.max(3, slot - 3);
  const y = (v: number) => (v / peak) * innerH;
  const sel = hover !== null ? days[hover] : null;
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? days.length) - 1));
    else if (e.key === "ArrowRight") setHover((h) => Math.min(days.length - 1, (h ?? -1) + 1));
    else if (e.key === "Escape") setHover(null);
    else return;
    e.preventDefault();
  };

  return (
    <div className="usage">
      <table className="usage-totals">
        <thead>
          <tr>
            <td />
            <th scope="col">
              <span className="sw mobile" aria-hidden /> Dados móveis
            </th>
            <th scope="col">
              <span className="sw wifi" aria-hidden /> Wi-Fi
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Hoje</th>
            <td>{dataSize(today.m)}</td>
            <td>{dataSize(today.w)}</td>
          </tr>
          <tr>
            <th scope="row">Este mês</th>
            <td>{dataSize(month.m)}</td>
            <td>{dataSize(month.w)}</td>
          </tr>
        </tbody>
      </table>

      <figure className="usage-chart">
        <figcaption className="usage-caption">
          <span>Últimos {days.length} dias</span>
          <span className="usage-read" aria-live="polite">
            {sel ? (
              <>
                <strong>
                  {weekday(sel.d)}, {dayLabel(sel.d)}
                </strong>{" "}
                · móveis {dataSize(sel.m)} · Wi-Fi {dataSize(sel.w)}
              </>
            ) : (
              <>Maior dia: {dataSize(peak)}</>
            )}
          </span>
        </figcaption>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`Consumo por dia nos últimos ${days.length} dias. Use as setas para ver cada dia.`}
          tabIndex={0}
          onKeyDown={onKey}
          onPointerLeave={() => setHover(null)}
          onBlur={() => setHover(null)}
        >
          <line x1={0} x2={W} y1={PAD.top + innerH + 0.5} y2={PAD.top + innerH + 0.5} className="usage-base" />
          {days.map((d, i) => {
            const x = PAD.left + i * slot + (slot - barW) / 2;
            const hm = y(d.m);
            const hw = y(d.w);
            const base = PAD.top + innerH;
            // 2 px de folga entre os dois segmentos quando os dois existem
            const gap = hm > 0 && hw > 0 ? 2 : 0;
            return (
              <g key={d.d} className={hover === i ? "on" : hover !== null ? "dim" : undefined}>
                {hm > 0 && <rect x={x} y={base - Math.max(hm, 1)} width={barW} height={Math.max(hm, 1)} rx={Math.min(2, barW / 2)} className="usage-m" />}
                {hw > 0 && <rect x={x} y={base - hm - gap - Math.max(hw, 1)} width={barW} height={Math.max(hw, 1)} rx={Math.min(2, barW / 2)} className="usage-w" />}
                {/* alvo de toque maior que a barra: a coluna inteira */}
                <rect x={PAD.left + i * slot} y={0} width={slot} height={H} fill="transparent" onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)} />
              </g>
            );
          })}
          <text x={0} y={H - 4} className="usage-axis">
            {dayLabel(days[0].d)}
          </text>
          <text x={W} y={H - 4} textAnchor="end" className="usage-axis">
            Hoje
          </text>
        </svg>
      </figure>

      {usage.apps.length > 0 && (
        <div className="usage-apps">
          <h3 className="device-sub">Apps que mais gastaram no mês</h3>
          <table>
            <thead>
              <tr>
                <th scope="col">App</th>
                <th scope="col">Móveis</th>
                <th scope="col">Wi-Fi</th>
              </tr>
            </thead>
            <tbody>
              {usage.apps.map((a) => (
                <tr key={a.pkg ?? a.label}>
                  <td title={a.pkg ?? undefined}>{a.label}</td>
                  <td>{dataSize(a.m)}</td>
                  <td>{dataSize(a.w)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <details className="usage-table">
        <summary>Ver os {days.length} dias em tabela</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Dia</th>
              <th scope="col">Móveis</th>
              <th scope="col">Wi-Fi</th>
            </tr>
          </thead>
          <tbody>
            {[...days].reverse().map((d) => (
              <tr key={d.d}>
                <td>
                  {weekday(d.d)}, {dayLabel(d.d)}
                </td>
                <td>{dataSize(d.m)}</td>
                <td>{dataSize(d.w)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <p className="device-note">Medido pelo próprio Android (como em Configurações → Uso de dados). {updatedLabel}</p>
    </div>
  );
}
