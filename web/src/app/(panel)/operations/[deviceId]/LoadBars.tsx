import { fmtTime } from "@/lib/opsFormat";

const BUCKET_MS = 5 * 60_000;
const W = 640;
const H = 200;
const PAD = { top: 12, right: 8, bottom: 24, left: 32 };

type Bucket = { t: number; ok: number; err: number };

/**
 * Barras a cada 5 min da carga: lidos (verde) e erros de bipagem (vermelho) empilhados. Faixa tracejada vermelha na
 * janela com mais erros e contorno verde no pico de acertos. Cores só por tokens (--icon-good / --icon-bad).
 * O título conta o que houve: com erros, quantos e quando; sem erros, a assertividade.
 */
export function LoadBars({
  scans,
  errors,
  startedAt,
  endAt,
}: {
  /** bipagens aceitas (lidos acumulados), mais nova primeiro, como vem da API */
  scans: { at: string; qty: number }[];
  /** horas das bipagens recusadas pelo SSW */
  errors: string[];
  startedAt: string;
  endAt: number;
}) {
  const t0 = Math.floor(new Date(startedAt).getTime() / BUCKET_MS) * BUCKET_MS;
  const t1 = Math.max(endAt, t0 + BUCKET_MS);
  const n = Math.min(144, Math.max(1, Math.ceil((t1 - t0) / BUCKET_MS)));
  const buckets: Bucket[] = Array.from({ length: n }, (_, i) => ({ t: t0 + i * BUCKET_MS, ok: 0, err: 0 }));
  const idx = (t: number) => Math.min(n - 1, Math.max(0, Math.floor((t - t0) / BUCKET_MS)));

  // lidos: a diferença do acumulado entre bipagens seguidas cai no balde da hora da bipagem
  const asc = [...scans].reverse();
  let prev = asc.length ? Math.max(0, asc[0].qty - 1) : 0;
  for (const s of asc) {
    buckets[idx(new Date(s.at).getTime())].ok += Math.max(0, s.qty - prev);
    prev = s.qty;
  }
  for (const e of errors) buckets[idx(new Date(e).getTime())].err += 1;

  const okTotal = buckets.reduce((a, b) => a + b.ok, 0);
  const errTotal = buckets.reduce((a, b) => a + b.err, 0);
  const yMax = Math.max(1, ...buckets.map((b) => b.ok + b.err));
  const worst = errTotal > 0 ? buckets.reduce((m, b, i) => (b.err > buckets[m].err ? i : m), 0) : -1;
  const peak = okTotal > 0 ? buckets.reduce((m, b, i) => (b.ok > buckets[m].ok ? i : m), 0) : -1;

  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const bw = iw / n;
  const y = (v: number) => PAD.top + ih - (v / yMax) * ih;
  const clock = (t: number) => fmtTime(new Date(t).toISOString());
  const rate = okTotal + errTotal > 0 ? Math.round((okTotal / (okTotal + errTotal)) * 1000) / 10 : null;

  const title =
    errTotal > 0
      ? `${errTotal} ${errTotal === 1 ? "erro" : "erros"} de bipagem, mais entre ${clock(buckets[worst].t)} e ${clock(buckets[worst].t + BUCKET_MS)}`
      : rate !== null
        ? `Sem erros de bipagem: assertividade de ${String(rate).replace(".", ",")}%`
        : "Ainda sem bipagens nesta carga";
  const labelEvery = Math.max(1, Math.ceil(n / 8));

  return (
    <figure className="load-bars">
      <figcaption className="load-bars-title">{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}. ${okTotal} volumes lidos em ${n} intervalos de 5 minutos.`}>
        {[0.5, 1].map((f) => (
          <g key={f}>
            <line className="chart-grid" x1={PAD.left} x2={W - PAD.right} y1={y(yMax * f)} y2={y(yMax * f)} />
            <text className="chart-label" x={PAD.left - 6} y={y(yMax * f) + 4} textAnchor="end">
              {Math.round(yMax * f)}
            </text>
          </g>
        ))}
        <line className="chart-axis" x1={PAD.left} x2={W - PAD.right} y1={y(0)} y2={y(0)} />
        {worst >= 0 && <rect className="load-bars-worst" x={PAD.left + worst * bw} y={PAD.top} width={bw} height={ih} />}
        {buckets.map((b, i) => {
          const x = PAD.left + i * bw + bw * 0.15;
          const w = Math.max(1, bw * 0.7);
          return (
            <g key={b.t}>
              <title>{`${clock(b.t)}–${clock(b.t + BUCKET_MS)}: ${b.ok} lidos, ${b.err} erros`}</title>
              {b.ok > 0 && <rect className={`load-bars-ok${i === peak ? " peak" : ""}`} x={x} y={y(b.ok)} width={w} height={y(0) - y(b.ok)} rx={Math.min(3, w / 3)} />}
              {b.err > 0 && <rect className="load-bars-err" x={x} y={y(b.ok + b.err)} width={w} height={y(b.ok) - y(b.ok + b.err)} rx={Math.min(3, w / 3)} />}
              {i % labelEvery === 0 && (
                <text className="chart-label" x={PAD.left + i * bw + bw / 2} y={H - 6} textAnchor="middle">
                  {clock(b.t)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="load-bars-legend small">
        <span>
          <i className="sw ok" /> Lidos
        </span>
        <span>
          <i className="sw err" /> Erros de bipagem
        </span>
      </div>
    </figure>
  );
}
