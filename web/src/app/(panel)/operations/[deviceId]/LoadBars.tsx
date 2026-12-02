import { CircleCheck } from "lucide-react";
import { TriangleAlert } from "@/components/animate-ui/icons/triangle-alert";
import { fmtTime } from "@/lib/opsFormat";

/** barras por minuto; carga com mais de 4 h volta para 5 min (240 barras ou mais ficam finas demais) */
const MINUTE_MS = 60_000;
const LONG_LOAD_MS = 4 * 60 * MINUTE_MS;
const PAD = { top: 22, right: 6, bottom: 24, left: 34 };

type Bucket = { t: number; ok: number; err: number };

/**
 * "Operação ao longo do tempo": barras a cada 5 min com lidos (verde) e erros de bipagem (vermelho) empilhados.
 * Faixa tracejada vermelha "Mais erros" na janela com mais erros e contorno verde "Pico de acertos" no maior balde.
 * Em cima, uma faixa conta o que houve (com erros, quantos e quando; sem erros, a assertividade). Só tokens de cor.
 */
export function LoadBars({
  user,
  scans,
  errors,
  startedAt,
  endAt,
  compact = false,
}: {
  user: string | null;
  /** bipagens aceitas (lidos acumulados), mais nova primeiro, como vem da API */
  scans: { at: string; qty: number }[];
  /** horas das bipagens recusadas pelo SSW */
  errors: string[];
  startedAt: string;
  endAt: number;
  /** celular: desenho de 326×190 com texto de 10 (canvas "Mobile-carga-historico") */
  compact?: boolean;
}) {
  const W = compact ? 326 : 1218;
  const H = compact ? 190 : 230;
  const BUCKET_MS = endAt - new Date(startedAt).getTime() > LONG_LOAD_MS ? 5 * MINUTE_MS : MINUTE_MS;
  const t0 = Math.floor(new Date(startedAt).getTime() / BUCKET_MS) * BUCKET_MS;
  const t1 = Math.max(endAt, t0 + BUCKET_MS);
  const n = Math.min(720, Math.max(1, Math.ceil((t1 - t0) / BUCKET_MS)));
  const bucketLabel = BUCKET_MS === MINUTE_MS ? "a cada minuto" : "a cada 5 minutos";
  const buckets: Bucket[] = Array.from({ length: n }, (_, i) => ({ t: t0 + i * BUCKET_MS, ok: 0, err: 0 }));
  const idx = (t: number) => Math.min(n - 1, Math.max(0, Math.floor((t - t0) / BUCKET_MS)));

  const asc = [...scans].reverse();
  let prev = asc.length ? Math.max(0, asc[0].qty - 1) : 0;
  for (const s of asc) {
    buckets[idx(new Date(s.at).getTime())].ok += Math.max(0, s.qty - prev);
    prev = s.qty;
  }
  for (const e of errors) buckets[idx(new Date(e).getTime())].err += 1;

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
      ? `${who} teve ${errTotal} ${errTotal === 1 ? "erro" : "erros"} de bipagem; o maior número entre ${clock(buckets[worst].t)} e ${clock(buckets[worst].t + BUCKET_MS)}.`
      : rate !== null
        ? `Sem erros de bipagem: assertividade de ${String(rate).replace(".", ",")}%.`
        : "Ainda sem bipagens nesta carga.";
  // horas no eixo em passos redondos conforme a duração (5, 10, 15, 30 ou 60 min; no celular, o dobro)
  const spanMin = (n * BUCKET_MS) / MINUTE_MS;
  const stepMin = (spanMin <= 30 ? 5 : spanMin <= 60 ? 10 : spanMin <= 120 ? 15 : spanMin <= 240 ? 30 : 60) * (compact ? 2 : 1);
  const labelAt = (t: number) => {
    const [hh, mm] = clock(t).split(":").map(Number);
    return (hh * 60 + mm) % stepMin === 0;
  };

  return (
    <figure className="load-bars">
      <figcaption className={`load-bars-alert${errTotal > 0 ? " bad" : " good"}`}>
        {errTotal > 0 ? <TriangleAlert size={18} strokeWidth={1.75} /> : <CircleCheck size={18} strokeWidth={1.75} aria-hidden />}
        <span>{summary}</span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className={compact ? "compact" : undefined} role="img" aria-label={`${summary} ${okTotal} volumes lidos em ${n} intervalos ${BUCKET_MS === MINUTE_MS ? "de 1 minuto" : "de 5 minutos"}.`}>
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
            <rect className="load-bars-worst" x={PAD.left + worst * bw} y={PAD.top - 4} width={bw} height={ih + 4} rx={6} />
            <text className="chart-label load-bars-tag bad" x={PAD.left + worst * bw + bw / 2} y={PAD.top - 10} textAnchor="middle">
              Mais erros
            </text>
          </g>
        )}
        {buckets.map((b, i) => {
          const x = PAD.left + i * bw + bw * 0.18;
          const w = Math.max(1, bw * 0.64);
          return (
            <g key={b.t}>
              <title>{`${clock(b.t)}–${clock(b.t + BUCKET_MS)}: ${b.ok} lidos, ${b.err} erros`}</title>
              {b.ok > 0 && <rect className={`load-bars-ok${i === peak ? " peak" : ""}`} x={x} y={y(b.ok)} width={w} height={y(0) - y(b.ok)} rx={Math.min(3, w / 3)} />}
              {b.err > 0 && <rect className="load-bars-err" x={x} y={y(b.ok + b.err)} width={w} height={y(b.ok) - y(b.ok + b.err)} rx={Math.min(3, w / 3)} />}
              {i === peak && i !== worst && (
                <text className="chart-label load-bars-tag good" x={x + w / 2} y={y(b.ok + b.err) - 8} textAnchor="middle">
                  Pico de acertos
                </text>
              )}
              {labelAt(b.t) && (
                <text className="chart-label" x={PAD.left + i * bw + bw / 2} y={H - 6} textAnchor="middle">
                  {clock(b.t)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <p className="muted small load-bars-foot">
        Bipagens {bucketLabel}. Total: {okTotal} {okTotal === 1 ? "lido" : "lidos"} e {errTotal} {errTotal === 1 ? "erro" : "erros"}.
      </p>
    </figure>
  );
}
