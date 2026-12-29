"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import { Button, Icon } from "@/ds";
import { fmtClock, fmtTime } from "@/lib/opsFormat";
import { fmtSpan, PAUSE_MS, timelineTitle, type Timeline } from "./timeline-model";
import s from "./timeline.module.css";

const MIN = 60_000;
/** zoom máximo: janela de uns 6 min. Níveis em potências de 2 até lá (quanto maior a carga, mais níveis) */
const MAX_WINDOW_MS = 6 * MIN;
function levelsFor(span: number): number[] {
  const max = Math.min(1024, 2 ** Math.max(0, Math.ceil(Math.log2(span / MAX_WINDOW_MS))));
  const out = [1];
  while (out[out.length - 1] < max) out.push(out[out.length - 1] * 2);
  return out;
}
/**
 * Granularidade pela janela visível: de 2 h para cima cada barra agrupa 2 min de bipagens; de 30 min a 2 h, 30 s;
 * abaixo disso cada traço é uma bipagem (com dica), desde que a janela tenha até uns 300 eventos (senão continua em
 * barras de 30 s). Numa carga de 6 h isso dá 2 min em 1× e 2×, 30 s em 4× e 8× e traços de 16× em diante.
 */
const MAX_TICKS = 300;
/** em tela estreita a barra não fica mais fina que isso (px): a faixa sobe para 5, 10, 15 ou 30 min */
const MIN_BAR_PX = 3;
const GRAINS = [30_000, 2 * MIN, 5 * MIN, 10 * MIN, 15 * MIN, 30 * MIN];
function bucketFor(view: number, eventsInView: number, width: number): number {
  const base = view >= 120 * MIN ? 2 * MIN : view >= 30 * MIN || eventsInView > MAX_TICKS ? 30_000 : 0;
  if (!base || !width) return base;
  return GRAINS.find((g) => g >= base && (g / view) * width >= MIN_BAR_PX) ?? GRAINS[GRAINS.length - 1];
}
/** largura dos traços (px) no modo traço: correta e erro (o erro é mais grosso: o estado não depende só da cor) */
const okW = (view: number) => (view <= 7 * MIN ? 4 : view <= 14 * MIN ? 3 : 2);
/**
 * Erros mais perto que isso viram um traço só com o selo da contagem e se separam ao aproximar. Fração da janela por
 * nível: numa carga de 6 h, 8 min em 1×, 3,5 min em 2×, 1,6 min em 4× e 0,7 min em 8×; de 16× em diante não agrupa
 * (só quando um erro cobriria o outro na tela).
 */
const ERR_MERGE_FRACTION = [8 / 370, 3.5 / 185, 1.6 / 92.5, 0.7 / 46.25];
const ERR_MERGE_MIN_PX = 20;
/** pausas a partir disso mostram a duração em qualquer zoom; as menores, de 2× em diante */
const BIG_PAUSE_MS = 8 * MIN;
/** rótulo do eixo: o menor passo que deixa ~64 px entre rótulos */
const AXIS_STEPS_MIN = [1, 2, 5, 10, 30, 60, 120, 240];
/** rótulos do eixo: o menor passo com até 12 rótulos na janela e pelo menos 48 px entre eles (60, 30, 10, 5, 2, 1 min) */
const AXIS_MAX_LABELS = 12;
const LABEL_GAP_PX = 48;
/** a roda precisa somar isso (px de rolagem) para trocar de nível; trackpads mandam passos pequenos */
const WHEEL_STEP = 80;

const hm = (t: number) => fmtTime(new Date(t).toISOString());
const hms = (t: number) => fmtClock(new Date(t).toISOString());
const pct1 = (v: number) => `${(Math.round(v * 10) / 10).toLocaleString("pt-BR")}%`;
const vols = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "volume" : "volumes"}`;
const errs = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "erro" : "erros"}`;
const grain = (ms: number) => (ms >= MIN ? `${ms / MIN} min` : `${ms / 1000} s`);

type Tip = { x: number; lines: [string, string?] } | null;
type View = { li: number; c: number };
type Bucket = { from: number; ok: number; err: number };

/** janela sempre dentro do eixo */
function clampTo(levels: number[], li: number, c: number, d0: number, d1: number): View {
  const l = Math.min(levels.length - 1, Math.max(0, li));
  const half = (d1 - d0) / levels[l] / 2;
  return { li: l, c: Math.min(d1 - half, Math.max(d0 + half, c)) };
}

/** barras da carga toda num tamanho de faixa, alinhadas ao relógio (não "dançam" ao arrastar) */
function bucketize(t: Timeline, ms: number): Bucket[] {
  if (!ms) return [];
  const map = new Map<number, Bucket>();
  const at = (v: number) => {
    const k = Math.floor(v / ms) * ms;
    let b = map.get(k);
    if (!b) map.set(k, (b = { from: k, ok: 0, err: 0 }));
    return b;
  };
  for (const c of t.correct) at(c.at).ok += c.qty;
  for (const e of t.errors) at(e.at).err += 1;
  return [...map.values()].filter((b) => b.ok > 0).sort((a, b) => a.from - b.from);
}

/**
 * Linha do tempo da carga (ritmo-referencias): bipagens agrupadas em barras (longe) ou um traço por bipagem (perto),
 * erros sempre como traços vermelhos (juntos demais, um pino mais alto que a faixa com a contagem), pausas de PAUSE_MS ou mais hachuradas
 * e a linha "agora". Ctrl + roda (ou pinça) = zoom no cursor; arrastar ou rolar na horizontal = mover;
 * teclado: + − 0 e setas.
 */
export function LoadTimeline({ t, user }: { t: Timeline; user?: string | null }) {
  const span = t.d1 - t.d0;
  const LEVELS = useMemo(() => levelsFor(span), [span]);
  const [vw, setVw] = useState<View>({ li: 0, c: t.d0 + span / 2 });
  const [drag, setDrag] = useState<{ x: number; c: number } | null>(null);
  const [tip, setTip] = useState<Tip>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [nudge, setNudge] = useState(false);
  const lane = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = lane.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // a roda decide na hora do evento se consome a rolagem (no limite do zoom, a página rola): lê a vista daqui
  const vwRef = useRef(vw);
  useEffect(() => {
    vwRef.current = vw;
  }, [vw]);
  useEffect(() => {
    const el = lane.current;
    if (!el) return;
    let acc = 0;
    let nudgeTimer: ReturnType<typeof setTimeout> | undefined;
    const onWheel = (e: WheelEvent) => {
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      // zoom só com Ctrl (ou Cmd) + rolagem; a pinça do trackpad chega como Ctrl + rolagem
      const zoomKey = e.ctrlKey || e.metaKey;
      const horizontal = e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (!zoomKey && !horizontal) {
        // rolagem comum: a página rola; um aviso rápido ensina o atalho
        setNudge(true);
        clearTimeout(nudgeTimer);
        nudgeTimer = setTimeout(() => setNudge(false), 1400);
        return;
      }
      if (zoomKey) e.preventDefault(); // sem isso o navegador amplia a página inteira
      const dx = (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * unit;
      const dy = horizontal ? 0 : e.deltaY * unit * (e.ctrlKey && Math.abs(e.deltaY) < 20 ? 4 : 1);
      const r = el.getBoundingClientRect();
      const v = vwRef.current;
      const view = (t.d1 - t.d0) / LEVELS[v.li];
      let next: View;
      if (Math.abs(dx) > Math.abs(dy)) {
        if (v.li === 0) return;
        next = clampTo(LEVELS, v.li, v.c + (dx / r.width) * view, t.d0, t.d1);
      } else {
        const dir = dy < 0 ? 1 : -1;
        if ((dir > 0 && v.li === LEVELS.length - 1) || (dir < 0 && v.li === 0)) {
          acc = 0;
          return; // no limite do zoom
        }
        acc += dy;
        if (Math.abs(acc) < WHEEL_STEP) return;
        acc = 0;
        // aproxima no ponto do cursor: o instante sob ele fica no mesmo lugar
        const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
        const w0 = Math.min(t.d1 - view, Math.max(t.d0, v.c - view / 2));
        const anchor = w0 + f * view;
        const nv = (t.d1 - t.d0) / LEVELS[v.li + dir];
        next = clampTo(LEVELS, v.li + dir, anchor - f * nv + nv / 2, t.d0, t.d1);
      }
      e.preventDefault();
      vwRef.current = next;
      setVw(next);
      setTip(null);
      setHover(null);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      clearTimeout(nudgeTimer);
    };
  }, [t.d0, t.d1, LEVELS]);

  const z = LEVELS[Math.min(vw.li, LEVELS.length - 1)];
  const view = span / z;
  const w0 = Math.min(t.d1 - view, Math.max(t.d0, vw.c - view / 2));
  const w1 = w0 + view;
  const x = (at: number) => ((at - w0) / view) * 100;
  const px = (at: number) => ((at - w0) / view) * w;
  const inView = (a: number, b = a) => b >= w0 && a <= w1;
  const zoomed = vw.li > 0;
  const eventsInView = useMemo(() => {
    let n = 0;
    for (const c of t.correct) if (c.at >= w0 && c.at <= w1) n++;
    for (const e of t.errors) if (e.at >= w0 && e.at <= w1) n++;
    return n;
  }, [t, w0, w1]);
  const bMs = bucketFor(view, eventsInView, w);
  const buckets = useMemo(() => bucketize(t, bMs), [t, bMs]);
  // altura das barras proporcional à contagem (a maior faixa da carga nesse tamanho = altura toda)
  const peak = useMemo(() => buckets.reduce((m, b) => Math.max(m, b.ok), 0), [buckets]);
  const set = (li: number, c: number) => setVw(clampTo(LEVELS, li, c, t.d0, t.d1));

  // arrastar com zoom: move a janela; para nas pontas
  const down = (e: RPointerEvent<HTMLDivElement>) => {
    if (!zoomed || e.button !== 0) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // sem captura (ponteiro já solto): o arrasto segue enquanto o ponteiro estiver na faixa
    }
    setDrag({ x: e.clientX, c: w0 + view / 2 });
    setTip(null);
    setHover(null);
  };
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const el = lane.current;
    if (!el) return;
    if (drag) {
      set(vw.li, drag.c - ((e.clientX - drag.x) / el.clientWidth) * view);
      return;
    }
    if (!bMs || e.pointerType === "touch") return;
    // barras: a dica sai da posição do ponteiro (sem um alvo por barra); erros e pausas têm a própria
    if ((e.target as HTMLElement).closest("button")) return;
    const r = el.getBoundingClientRect();
    const k = Math.floor((w0 + ((e.clientX - r.left) / r.width) * view) / bMs) * bMs;
    if (hover === k) return;
    const b = buckets.find((q) => q.from === k);
    if (!b) {
      if (hover !== null) setHover(null);
      if (tip) setTip(null);
      return;
    }
    setHover(k);
    setTip({ x: x(k + bMs / 2), lines: [[vols(b.ok), b.err ? errs(b.err) : null].filter(Boolean).join(" e "), `${hms(k)} a ${hms(k + bMs)}`] });
  };
  const up = () => setDrag(null);
  const leave = () => {
    if (drag) return;
    setTip(null);
    setHover(null);
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const k = e.key;
    if (k === "+" || k === "=") set(vw.li + 1, w0 + view / 2);
    else if (k === "-" || k === "_") set(vw.li - 1, w0 + view / 2);
    else if (k === "0" || k === "Home") set(0, t.d0 + span / 2);
    else if ((k === "ArrowLeft" || k === "ArrowRight") && zoomed) set(vw.li, w0 + view / 2 + (k === "ArrowLeft" ? -1 : 1) * view * 0.2);
    else return;
    e.preventDefault();
    // a tecla veio de um erro ou pausa focado, que pode sumir com o zoom: o foco volta para a linha do tempo
    if (e.target !== e.currentTarget) e.currentTarget.focus();
  };
  const showTip = (v: Tip) => !drag && setTip(v);

  // bipagens corretas: barras (até 8×) ou um traço cada (16× em diante)
  let marks: ReactNode;
  if (bMs) {
    const bw = (bMs / view) * 100;
    marks = buckets
      .filter((b) => inView(b.from, b.from + bMs))
      .map((b) => (
        <span
          key={b.from}
          className={s.bar}
          data-on={hover === b.from || undefined}
          style={{ left: `${x(b.from)}%`, width: `${bw}%`, height: `${Math.max(10, (b.ok / (peak || 1)) * 100)}%` }}
        />
      ));
  } else {
    marks = t.correct
      .filter((c) => inView(c.at))
      .map((c, i) => (
        <span
          key={`o${i}`}
          className={s.ok}
          style={{ left: `${x(c.at)}%`, width: okW(view) }}
          onPointerEnter={() => showTip({ x: x(c.at), lines: ["Bipagem correta", hms(c.at)] })}
          onPointerLeave={() => setTip(null)}
        />
      ));
  }

  // erros: sempre traços; os que ficam juntos demais viram um traço só com a contagem
  const errW = okW(view) + 2;
  // até 8×: o limite de tempo do nível, e nunca menos que ERR_MERGE_MIN_PX na tela (em tela estreita os selos não se atropelam)
  const mergeMs = vw.li < ERR_MERGE_FRACTION.length ? Math.max(ERR_MERGE_FRACTION[vw.li] * view, w ? (ERR_MERGE_MIN_PX / w) * view : 0) : 0;
  const errGroups: { at: number; from: number; to: number; n: number; message: string | null }[] = [];
  for (const e of t.errors) {
    if (!inView(e.at)) continue;
    const g = errGroups[errGroups.length - 1];
    if (g && (e.at - g.to < mergeMs || (w > 0 && px(e.at) - px(g.to) < errW))) {
      g.to = e.at;
      g.n += 1;
      g.at = (g.from + g.to) / 2;
    } else errGroups.push({ at: e.at, from: e.at, to: e.at, n: 1, message: e.message });
  }
  const step = (AXIS_STEPS_MIN.find((m) => view / (m * MIN) < AXIS_MAX_LABELS && (!w || ((m * MIN) / view) * w >= LABEL_GAP_PX)) ?? 480) * MIN;
  const ticks: number[] = [];
  for (let at = Math.ceil(w0 / step) * step; at <= w1; at += step) ticks.push(at);
  const rate = t.okCount + t.errCount > 0 ? (t.okCount / (t.okCount + t.errCount)) * 100 : null;
  const active = t.end > t.start ? (t.activeMs / (t.end - t.start)) * 100 : 100;

  // rótulos das pausas acima da faixa, na parte visível de cada uma (as mais longas primeiro; as pequenas só de 2× em
  // diante), desviando dos selos dos erros; o que colidiria fica só na dica
  const labels: { key: string; left: number; node: ReactNode }[] = [];
  if (w) {
    const taken: [number, number][] = errGroups.filter((g) => g.n > 1).map((g) => [px(g.at) - 12, px(g.at) + 12]);
    // centrado na pausa; se bater num selo ou noutro rótulo, desliza para o lado, sem deixar de tocar a pausa
    // slack: quanto o rótulo pode passar da borda do trecho (a faixa dos erros aceita um rótulo ao lado)
    const place = (from: number, to: number, width: number, slack = 0) => {
      const a0 = px(Math.max(from, w0));
      const a1 = px(Math.min(to, w1));
      const c = (a0 + a1) / 2;
      const free = (l: number) => !taken.some(([p, q]) => l < q + 6 && l + width > p - 6);
      const tries = [c - width / 2, ...taken.flatMap(([p, q]) => [q + 6, p - 6 - width])]
        .map((l) => Math.max(0, Math.min(w - width, l)))
        .filter((l) => l < a1 + slack && l + width > a0 - slack)
        .sort((p, q) => Math.abs(p + width / 2 - c) - Math.abs(q + width / 2 - c));
      const l = tries.find(free);
      if (l === undefined) return null;
      taken.push([l, l + width]);
      return l;
    };
    // trecho com mais erros: a faixa tracejada leva o texto (curto em 1×)
    const worst = t.worst;
    if (worst && inView(worst.from, worst.to)) {
      // sem espaço para a forma longa, tenta a curta
      const texts = [zoomed && user ? `${user} registrou ${errs(worst.count)}` : null, errs(worst.count)].filter((v): v is string => !!v);
      for (const text of texts) {
        const l = place(worst.from, worst.to, 12 + text.length * 6.6, 48);
        if (l === null) continue;
        labels.push({ key: "worst", left: l, node: <span className={s.worstLabel}>{text}</span> });
        break;
      }
    }
    [...t.pauses]
      .filter((p) => inView(p.from, p.to) && (zoomed || p.to - p.from >= BIG_PAUSE_MS))
      .sort((p, q) => q.to - q.from - (p.to - p.from))
      .forEach((p) => {
        const l = place(p.from, p.to, 18 + fmtSpan(p.to - p.from).length * 6.2);
        if (l !== null)
          labels.push({
            key: `p${p.from}`,
            left: l,
            node: (
              <>
                <Icon name="alerta" size={14} /> {fmtSpan(p.to - p.from)}
              </>
            ),
          });
      });
  }

  const grainText = bMs ? `Cada barra agrupa ${grain(bMs)} de bipagens. Onde não há barra, não houve bipagem.` : "Cada traço é uma bipagem.";

  return (
    <section className={s.card} aria-labelledby="tl-title">
      <div className={s.head}>
        <div className={s.headText}>
          <h2 id="tl-title" className={s.title}>
            {timelineTitle(t)}
          </h2>
          <p className={s.sub}>
            De {hm(t.d0)} às {hm(t.d1)}. Pausa é um intervalo de {fmtSpan(PAUSE_MS)} ou mais sem bipar.
          </p>
        </div>
        <dl className={s.kpis}>
          <div>
            <dt>Tempo ativo</dt>
            <dd>
              <strong>{Math.round(active)}%</strong>
              <small>{fmtSpan(t.activeMs)}</small>
            </dd>
          </div>
          {rate !== null && (
            <div>
              <dt>Assertividade</dt>
              <dd>
                <strong className={rate === 100 ? s.perfect : undefined}>{pct1(rate)}</strong>
                <small>
                  {t.okCount.toLocaleString("pt-BR")} {t.okCount === 1 ? "correta" : "corretas"}, {t.errCount ? `${t.errCount.toLocaleString("pt-BR")} com erro` : "nenhum erro"}
                </small>
              </dd>
            </div>
          )}
        </dl>
      </div>

      <div className={s.tools}>
        <span className={s.hint}>{zoomed ? "Ctrl + rolagem para aproximar ou afastar, arraste para mover" : "Ctrl + rolagem sobre a linha do tempo para aproximar"}</span>
        <span className={s.level} aria-live="polite">
          <span className="sr-only">Zoom </span>
          {z}×
        </span>
        <span className={s.range}>
          {hm(w0)} a {hm(w1)}
        </span>
        <Button variant="secondary" size="sm" onClick={() => set(0, t.d0 + span / 2)} disabled={!zoomed}>
          Ver tudo
        </Button>
      </div>

      <div className={s.plot}>
        <div className={s.clip}>
          <div
            ref={lane}
            className={s.lane}
            tabIndex={0}
            role="group"
            aria-label={`Linha do tempo de ${hm(w0)} a ${hm(w1)}, zoom ${z}×. Use + e − para aproximar, setas para mover e 0 para ver tudo.`}
            data-zoomed={zoomed || undefined}
            data-dragging={drag ? "" : undefined}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onPointerLeave={leave}
            onKeyDown={key}
          >
            <div className={s.labels} aria-hidden="true">
              {labels.map((l) => (
                <span key={l.key} className={s.pauseLabel} style={{ left: l.left }}>
                  {l.node}
                </span>
              ))}
            </div>
            {nudge && (
              <div className={s.nudge} aria-hidden="true">
                Use Ctrl + rolagem para aproximar
              </div>
            )}
            <div className={s.track}>
              {t.pauses
                .filter((p) => inView(p.from, p.to))
                .map((p) => {
                  const text = `Pausa, ${fmtSpan(p.to - p.from)}${p.ongoing ? " (em curso)" : ""}`;
                  const when = `${hms(p.from)} a ${p.ongoing ? "agora" : hms(p.to)}`;
                  const v: Tip = { x: x((p.from + p.to) / 2), lines: [text, when] };
                  return (
                    <button
                      key={`p${p.from}`}
                      type="button"
                      className={s.pause}
                      style={{ left: `${x(p.from)}%`, width: `${((p.to - p.from) / view) * 100}%` }}
                      aria-label={`${text}, de ${when}`}
                      onPointerEnter={() => {
                        setHover(null);
                        showTip(v);
                      }}
                      onPointerLeave={() => setTip(null)}
                      onFocus={() => showTip(v)}
                      onBlur={() => setTip(null)}
                    />
                  );
                })}
              {t.worst && inView(t.worst.from, t.worst.to) && (
                <span
                  className={s.worst}
                  style={{ left: `${x(t.worst.from)}%`, width: `${((t.worst.to - t.worst.from) / view) * 100}%` }}
                  aria-hidden="true"
                />
              )}
              {marks}
              {errGroups.map((g) => {
                const v: Tip =
                  g.n === 1
                    ? { x: x(g.at), lines: [`Erro às ${hms(g.at)}`, g.message ?? "Erro sem mensagem do SSW"] }
                    : { x: x(g.at), lines: [`${g.n} erros`, `${hms(g.from)} a ${hms(g.to)} · aproxime para separar`] };
                return (
                  <button
                    key={`e${g.from}`}
                    type="button"
                    className={s.err}
                    data-pin={g.n > 1 || undefined}
                    style={{ left: `${x(g.at)}%`, width: errW }}
                    aria-label={`${v.lines[0]}: ${v.lines[1]}`}
                    onPointerEnter={() => {
                      setHover(null);
                      showTip(v);
                    }}
                    onPointerLeave={() => setTip(null)}
                    onFocus={() => showTip(v)}
                    onBlur={() => setTip(null)}
                  >
                    {g.n > 1 && (
                      <span className={s.errCount} aria-hidden="true">
                        {g.n}
                      </span>
                    )}
                  </button>
                );
              })}
              {t.open && inView(t.end) && <span className={s.now} style={{ left: `${x(t.end)}%` }} aria-hidden="true" />}
            </div>
          </div>
          <div className={s.axis} aria-hidden="true">
            {ticks.map((at) => (
              <span key={at} style={{ left: `${x(at)}%` }} data-edge={x(at) < 3 ? "start" : x(at) > 97 ? "end" : undefined}>
                {hm(at)}
              </span>
            ))}
          </div>
        </div>
        {tip && (
          <div className={s.tip} role="tooltip" style={{ left: `${Math.min(92, Math.max(8, tip.x))}%` }}>
            <strong>{tip.lines[0]}</strong>
            {tip.lines[1] && <span>{tip.lines[1]}</span>}
          </div>
        )}
      </div>

      <div className={s.foot}>
        <ul className={s.legend}>
          <li>
            <i className={bMs ? s.swBar : s.swOk} /> {bMs ? "Bipagens" : "Bipagem correta"}
          </li>
          {t.errCount > 0 && (
            <li>
              <i className={s.swErr} /> Erro de bipagem
            </li>
          )}
          {t.pauses.length > 0 && (
            <li>
              <i className={s.swPause} /> Pausa de {fmtSpan(PAUSE_MS)} ou mais
            </li>
          )}
          {t.open && (
            <li>
              <i className={s.swNow} /> Agora, {hm(t.end)}
            </li>
          )}
        </ul>
        <p className={s.grain}>{grainText}</p>
      </div>
    </section>
  );
}
