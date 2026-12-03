"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { CircleCheck } from "lucide-react";
import { TriangleAlert } from "@/components/animate-ui/icons/triangle-alert";
import { fmtClock, fmtQty, fmtTime } from "@/lib/opsFormat";

const MINUTE_MS = 60_000;
/** tamanhos de barra possíveis: o menor que caiba no limite de barras, para o gráfico ficar denso em qualquer duração */
const BUCKETS_MS = [10, 15, 30, 60, 120, 300, 600, 900, 1800].map((s) => s * 1000);
const fmtBucket = (ms: number) => (ms < MINUTE_MS ? `${ms / 1000} s` : ms === MINUTE_MS ? "1 minuto" : `${ms / MINUTE_MS} minutos`);
const PAD = { top: 22, right: 6, bottom: 24, left: 34 };

type Bucket = { t: number; ok: number; err: number; /** volume lido acumulado no fim do intervalo */ pos: number; msgs: Map<string, number> };

/**
 * "Operação ao longo do tempo": lidos (verde) e erros de bipagem (vermelho) empilhados, em barras finas cujo
 * intervalo (10 s a 30 min) se ajusta à duração da carga. Linha tracejada "Mais erros" no intervalo com mais erros
 * e a marca "Pico de acertos" no maior.
 * Em cima, uma faixa conta o que houve (com erros, quantos e quando; sem erros, a assertividade). Só tokens de cor.
 * Passar o mouse (ou tocar, ou usar as setas com o gráfico em foco) mostra um cartão com o intervalo: horário, lidos,
 * erros, acerto, volume acumulado e a mensagem de erro mais comum.
 */
export function LoadBars({
  user,
  scans,
  errors,
  startedAt,
  endAt,
  total = null,
  compact = false,
}: {
  user: string | null;
  /** bipagens aceitas (lidos acumulados), mais nova primeiro, como vem da API */
  scans: { at: string; qty: number }[];
  /** bipagens recusadas pelo SSW: hora e mensagem */
  errors: { at: string; error: string | null }[];
  startedAt: string;
  endAt: number;
  /** volumes da carga (para "volume X de Y" no cartão) */
  total?: number | null;
  /** celular: desenho de 326×190 com texto de 10 (canvas "Mobile-carga-historico") */
  compact?: boolean;
}) {
  const W = compact ? 326 : 1218;
  const H = compact ? 190 : 230;
  const span = Math.max(MINUTE_MS, endAt - new Date(startedAt).getTime());
  const maxBars = compact ? 60 : 150;
  const BUCKET_MS = BUCKETS_MS.find((b) => span / b <= maxBars) ?? BUCKETS_MS[BUCKETS_MS.length - 1];
  const t0 = Math.floor(new Date(startedAt).getTime() / BUCKET_MS) * BUCKET_MS;
  const t1 = Math.max(endAt, t0 + BUCKET_MS);
  const n = Math.min(maxBars + 2, Math.max(1, Math.ceil((t1 - t0) / BUCKET_MS)));
  const bucketLabel = `a cada ${fmtBucket(BUCKET_MS)}`;
  const [hover, setHover] = useState<number | null>(null);
  const buckets: Bucket[] = Array.from({ length: n }, (_, i) => ({ t: t0 + i * BUCKET_MS, ok: 0, err: 0, pos: 0, msgs: new Map() }));
  const idx = (t: number) => Math.min(n - 1, Math.max(0, Math.floor((t - t0) / BUCKET_MS)));

  const asc = [...scans].reverse();
  let prev = asc.length ? Math.max(0, asc[0].qty - 1) : 0;
  for (const s of asc) {
    const b = buckets[idx(new Date(s.at).getTime())];
    b.ok += Math.max(0, s.qty - prev);
    b.pos = Math.max(b.pos, s.qty);
    prev = s.qty;
  }
  for (let i = 1; i < n; i++) buckets[i].pos = Math.max(buckets[i].pos, buckets[i - 1].pos);
  for (const e of errors) {
    const b = buckets[idx(new Date(e.at).getTime())];
    b.err += 1;
    const m = (e.error ?? "Erro sem mensagem").trim();
    b.msgs.set(m, (b.msgs.get(m) ?? 0) + 1);
  }

  const okTotal = buckets.reduce((a, b) => a + b.ok, 0);
  const errTotal = buckets.reduce((a, b) => a + b.err, 0);
  const peakVal = Math.max(1, ...buckets.map((b) => b.ok + b.err));
  // linhas de grade em passos redondos (0, 5, 10… como no canvas)
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((st) => peakVal / st <= 5) ?? 1000;
  const yMax = Math.ceil(peakVal / step) * step;
  const ticks = Array.from({ length: yMax / step + 1 }, (_, i) => i * step);
  const worst = errTotal > 0 ? buckets.reduce((m, b, i) => (b.err > buckets[m].err ? i : m), 0) : -1;
  const peak = okTotal > 0 ? buckets.reduce((m, b, i) => (b.ok > buckets[m].ok ? i : m), 0) : -1;

  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const bw = iw / n;
  const y = (v: number) => PAD.top + ih - (v / yMax) * ih;
  const clock = (t: number) => fmtTime(new Date(t).toISOString());
  const rate = okTotal + errTotal > 0 ? Math.round((okTotal / (okTotal + errTotal)) * 1000) / 10 : null;
  const who = user ?? "O colaborador";
  const summary =
    errTotal > 0
      ? `${who} teve ${errTotal} ${errTotal === 1 ? "erro" : "erros"} de bipagem; o maior número ${BUCKET_MS < MINUTE_MS ? `por volta das ${clock(buckets[worst].t)}` : `entre ${clock(buckets[worst].t)} e ${clock(buckets[worst].t + BUCKET_MS)}`}.`
      : rate !== null
        ? `Sem erros de bipagem: assertividade de ${String(rate).replace(".", ",")}%.`
        : "Ainda sem bipagens nesta carga.";
  // horas no eixo em passos redondos conforme a duração (2, 5, 10, 15, 30 ou 60 min; no celular, o dobro).
  // A marca vai na barra que contém a hora redonda (fuso do Brasil é hora cheia, então o resto em UTC serve).
  const spanMin = (n * BUCKET_MS) / MINUTE_MS;
  const stepMs = (spanMin <= 12 ? 2 : spanMin <= 30 ? 5 : spanMin <= 60 ? 10 : spanMin <= 120 ? 15 : spanMin <= 240 ? 30 : 60) * (compact ? 2 : 1) * MINUTE_MS;
  // etiqueta perto da borda alinha para dentro, sem encostar no eixo
  const anchor = (i: number) => (i < n * 0.08 ? "start" : i > n * 0.92 ? "end" : "middle");
  const tickIn = (t: number) => {
    const mark = Math.ceil(t / stepMs) * stepMs;
    return mark < t + BUCKET_MS ? mark : null;
  };

  // cartão do intervalo em foco: ao lado da barra (à direita; na metade direita do gráfico, à esquerda), sem cobri-la
  const pick = (e: PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHover(Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * n))));
  };
  const keys = (e: KeyboardEvent<SVGSVGElement>) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (e.key === "Escape") return setHover(null);
    if (!d) return;
    e.preventDefault();
    setHover((h) => Math.min(n - 1, Math.max(0, h === null ? (d > 0 ? 0 : n - 1) : h + d)));
  };
  const hb = hover === null ? null : buckets[hover];
  const hx = hover === null ? 0 : ((PAD.left + hover * bw + bw / 2) / W) * 100;
  const range = (t: number) => (BUCKET_MS < MINUTE_MS ? `${fmtClock(new Date(t).toISOString())} – ${fmtClock(new Date(t + BUCKET_MS).toISOString())}` : `${clock(t)} – ${clock(t + BUCKET_MS)}`);
  const top = hb ? [...hb.msgs].sort((a, b) => b[1] - a[1])[0] : undefined;

  return (
    <figure className="load-bars">
      <figcaption className={`load-bars-alert${errTotal > 0 ? " bad" : " good"}`}>
        {errTotal > 0 ? <TriangleAlert size={18} strokeWidth={1.75} /> : <CircleCheck size={18} strokeWidth={1.75} aria-hidden />}
        <span>{summary}</span>
      </figcaption>
      <div className="load-bars-plot">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={compact ? "compact" : undefined}
        role="img"
        tabIndex={0}
        onKeyDown={keys}
        onBlur={() => setHover(null)}
        aria-label={`${summary} ${okTotal} volumes lidos em ${n} intervalos de ${fmtBucket(BUCKET_MS)}. Use as setas para ver cada intervalo.`}
      >
        {hover !== null && <rect className="load-bars-hover" x={PAD.left + hover * bw} y={PAD.top} width={bw} height={ih} />}
        {ticks.map((v) => (
          <g key={v}>
            <line className="chart-grid" x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} />
            <text className="chart-label" x={PAD.left - 8} y={y(v) + 4} textAnchor="end">
              {v}
            </text>
          </g>
        ))}
        {worst >= 0 && (
          <g>
            <line className="load-bars-worst" x1={PAD.left + worst * bw + bw / 2} x2={PAD.left + worst * bw + bw / 2} y1={PAD.top - 2} y2={y(0)} />
            <text className="chart-label load-bars-tag bad" x={PAD.left + worst * bw + bw / 2} y={PAD.top - 8} textAnchor={anchor(worst)}>
              Mais erros
            </text>
          </g>
        )}
        {buckets.map((b, i) => {
          // barras finas: 70% do intervalo, entre 1 e 8 px (carga curta não vira blocos largos), cantos de no máximo 2
          const w = Math.min(8, Math.max(1, bw * 0.7));
          const x = PAD.left + i * bw + (bw - w) / 2;
          const tick = tickIn(b.t);
          return (
            <g key={b.t}>
              {b.ok > 0 && <rect className={`load-bars-ok${i === peak ? " peak" : ""}`} x={x} y={y(b.ok)} width={w} height={y(0) - y(b.ok)} rx={Math.min(2, w / 3)} />}
              {b.err > 0 && <rect className="load-bars-err" x={x} y={y(b.ok + b.err)} width={w} height={y(b.ok) - y(b.ok + b.err)} rx={Math.min(2, w / 3)} />}
              {i === peak && i !== worst && (
                <text className="chart-label load-bars-tag good" x={anchor(i) === "start" ? x : anchor(i) === "end" ? x + w : x + w / 2} y={y(b.ok + b.err) - 8} textAnchor={anchor(i)}>
                  Pico de acertos
                </text>
              )}
              {tick !== null && (
                <text className="chart-label" x={PAD.left + i * bw + bw / 2} y={H - 6} textAnchor="middle">
                  {clock(tick)}
                </text>
              )}
            </g>
          );
        })}
        <rect className="load-bars-hit" x={PAD.left} y={0} width={iw} height={H} onPointerMove={pick} onPointerDown={pick} onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)} />
      </svg>
      {hb && (
        <div className={`load-bars-tip${hx > 55 ? " to-left" : ""}`} style={{ left: `${hx}%` }} role="status" aria-live="polite">
          <span className="tip-time">{range(hb.t)}</span>
          <span className="tip-row">
            <i className="sw ok" /> Lidos <b>{fmtQty(hb.ok)}</b>
          </span>
          <span className="tip-row">
            <i className="sw err" /> Erros <b>{fmtQty(hb.err)}</b>
          </span>
          {hb.ok + hb.err > 0 && (
            <span className="tip-row">
              Acerto <b>{String(Math.round((hb.ok / (hb.ok + hb.err)) * 1000) / 10).replace(".", ",")}%</b>
            </span>
          )}
          <span className="tip-row">
            Lido até aqui <b>{fmtQty(hb.pos)}{total ? ` de ${fmtQty(total)}` : ""}</b>
          </span>
          {top && (
            <span className="tip-msg">
              {top[1] > 1 ? `${top[1]}× ` : ""}
              {top[0]}
            </span>
          )}
        </div>
      )}
      </div>
      <p className="muted small load-bars-foot">
        Bipagens {bucketLabel}. Total: {okTotal} {okTotal === 1 ? "lido" : "lidos"} e {errTotal} {errTotal === 1 ? "erro" : "erros"}.
      </p>
    </figure>
  );
}
