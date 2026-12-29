"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Badge, Button, ButtonLink, EmptyState, Icon, Pagination, Segmented, Table, Td, Th, Tr } from "@/ds";
import type { OpsDetail } from "@/lib/api";
import { useClockValue } from "@/lib/clock";
import { TZ } from "@/lib/format";
import { loadStatus } from "@/lib/loadStatus";
import { fmtAgo, fmtClock, fmtDuration, fmtMoney, fmtQty, fmtTime } from "@/lib/opsFormat";
import { useOpsStream } from "@/lib/useOpsStream";
import { perMinute } from "../live-model";
import { LoadTimeline } from "./LoadTimeline";
import { buildTimeline, fmtSpan, pausesNote, type Timeline } from "./timeline-model";
import s from "./detail.module.css";

type Op = NonNullable<OpsDetail["operation"]>;
type Row = { at: string; kind: string; codes: string[]; qty: number | null; delta: number; intervalSec: number | null; error: string | null; shotId: string | null };

const PER_PAGE = 10;
const LONG_GAP_SEC = 60;

/**
 * Uma linha por bipagem (o "lidos" subiu), com o código lido nela, mais os códigos que não contaram (outra carga, erro
 * do SSW com a mensagem que apareceu, repetido sem mensagem), na hora em que apareceram. O código casa com a bipagem
 * pela contagem de lidos no momento da leitura.
 */
function scanRows(d: OpsDetail): Row[] {
  const lido = new Map<number, string[]>();
  for (const c of d.codes ?? []) {
    if (c.kind !== "lido" || c.readQty === null) continue;
    lido.set(c.readQty, [...(lido.get(c.readQty) ?? []), c.code]);
  }
  const rows: Row[] = d.scans.map((x) => {
    const codes: string[] = [];
    for (let q = x.qty - Math.max(1, x.delta) + 1; q <= x.qty; q++) codes.push(...(lido.get(q) ?? []));
    return { at: x.at, kind: "lido", codes, qty: x.qty, delta: x.delta, intervalSec: x.intervalSec, error: null, shotId: null };
  });
  for (const c of d.codes ?? []) {
    if (c.kind === "lido") continue;
    rows.push({ at: c.at, kind: c.kind, codes: [c.code], qty: c.readQty, delta: 0, intervalSec: null, error: c.error ?? null, shotId: c.shotId ?? null });
  }
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

const KIND: Record<string, { icon: "sucesso" | "erro" | "alerta"; tone: string; text: string }> = {
  lido: { icon: "sucesso", tone: "ok", text: "Volume lido com sucesso" },
  erro: { icon: "erro", tone: "bad", text: "Erro do SSW" },
  outra: { icon: "alerta", tone: "warn", text: "Volume de outra carga" },
  nao_contou: { icon: "alerta", tone: "warn", text: "Leitura não contou" },
};
const kindOf = (k: string) => KIND[k] ?? { icon: "alerta" as const, tone: "warn", text: k };
const gap = (sec: number | null) => (sec === null ? "—" : sec >= LONG_GAP_SEC ? fmtDuration(sec) : `${Math.round(sec)} s`);
const dayTime = (iso: string) =>
  `${new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit" })}, ${fmtTime(iso)}`;
const kg = (v: number) => `${Math.round(v).toLocaleString("pt-BR")} kg`;

/** Relê a página quando o card deste coletor muda (no máximo 1×/s), enquanto a carga está aberta. */
function useLiveRefresh(deviceId: string, enabled: boolean) {
  const router = useRouter();
  const last = useRef(0);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  useOpsStream({
    card: (c) => {
      if (!enabled || c.deviceId !== deviceId || pending.current) return;
      const wait = Math.max(0, 1000 - (Date.now() - last.current));
      pending.current = setTimeout(() => {
        pending.current = null;
        last.current = Date.now();
        router.refresh();
      }, wait);
    },
  });
}

/** Detalhe da carga (Proto-Detalhe): cabeçalho, indicadores, tempos, gráfico de bipagens e o histórico. */
export function LoadDetail({ d, pinned }: { d: OpsDetail; pinned: boolean }) {
  const router = useRouter();
  const op = d.operation;
  const open = !!op && !op.endedAt;
  // a carga aberta do coletor (sem ?op=, ou a mesma) acompanha ao vivo; uma carga escolhida que já fechou, não
  useLiveRefresh(d.device.id, open || !pinned);
  const [tab, setTab] = useState<"resumo" | "bipagens">("resumo");
  const back = () => (window.history.length > 1 ? router.back() : router.push("/cargas"));
  // linha do tempo e "tempo ativo": com a carga aberta, o fim (agora) e a pausa em curso andam a cada 5 s
  const tick = useClockValue((now) => (open ? Math.floor(now / 5000) : 0), d.serverTime);
  const tl = useMemo(() => buildTimeline(d, open ? Math.max(d.serverTime, tick * 5000) : d.serverTime), [d, open, tick]);

  if (!op)
    return (
      <div className={s.page}>
        <header className={s.head}>
          <Button variant="secondary" icon="seta-esquerda" iconOnly label="Voltar" onClick={back} className={s.back} />
          <div className={s.headText}>
            <h1 className={s.title}>{d.device.name}</h1>
          </div>
        </header>
        <EmptyState icon="cargas" title="Nenhuma carga registrada neste coletor">
          {d.card?.user ? `${d.card.user} está logado, sem carga aberta.` : "As cargas aparecem aqui quando o coletor começar a bipar no SSW."}
        </EmptyState>
      </div>
    );

  const st = loadStatus({ endedAt: op.endedAt, endReason: op.endReason, endDetail: op.endDetail, readQty: op.read.qty, totalQty: op.total.qty });
  const user = op.user ?? d.card?.user ?? null;
  const plate = op.realPlate || op.plate;

  return (
    <div className={s.page}>
      <header className={s.head}>
        <Button variant="secondary" icon="seta-esquerda" iconOnly label="Voltar" onClick={back} className={s.back} />
        <div className={s.headText}>
          <div className={s.titleRow}>
            <h1 className={s.title}>{plate}</h1>
            <Badge tone={st.tone} icon={st.icon}>
              {st.label}
            </Badge>
          </div>
          <p className={s.sub}>
            {op.fnLabel}
            {op.branch ? `, ${op.branch}` : ""}
          </p>
        </div>
        {open && (
          <ButtonLink href="/operations" prefetch={false} variant="secondary" icon="bipagens" className={s.follow}>
            Acompanhar ao vivo
          </ButtonLink>
        )}
      </header>

      <Segmented
        className={s.tabs}
        label="Seção do detalhe"
        value={tab}
        onChange={(v) => setTab(v as "resumo" | "bipagens")}
        options={[
          { value: "resumo", label: "Resumo" },
          { value: "bipagens", label: "Bipagens" },
        ]}
      />

      <div className={s.section} data-mobile-hidden={tab !== "resumo" || undefined}>
        <Info d={d} op={op} user={user} />
        <Indicators op={op} />
        <Times d={d} op={op} open={open} tl={tl} />
      </div>

      <div className={s.section} data-mobile-hidden={tab !== "bipagens" || undefined}>
        {tl && <LoadTimeline t={tl} user={user} />}
        <History d={d} op={op} />
      </div>
    </div>
  );
}

function Info({ d, op, user }: { d: OpsDetail; op: Op; user: string | null }) {
  const done = d.today.filter((o) => o.endedAt && o.endReason === "concluded").length;
  const running = d.today.filter((o) => !o.endedAt).length;
  const other = d.today.length - done - running;
  const note = [
    done ? `${done} ${done === 1 ? "concluída" : "concluídas"}` : null,
    running ? `${running} em andamento` : null,
    other ? `${other} sem concluir` : null,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <dl className={`${s.card} ${s.info}`}>
      <div>
        <dt>Colaborador</dt>
        <dd>{user ?? "—"}</dd>
      </div>
      <div>
        <dt>Coletor</dt>
        <dd>
          <Link href={`/devices/${d.device.id}`} prefetch={false} className={s.device} aria-label={`Abrir o coletor ${d.device.name}`}>
            {d.device.name}
          </Link>
        </dd>
      </div>
      <div>
        <dt>Início da carga</dt>
        <dd>{dayTime(op.startedAt)}</dd>
      </div>
      <div>
        <dt>Cargas hoje no coletor</dt>
        <dd>
          {d.today.length}
          {note && <small className={s.note}>{note}</small>}
        </dd>
      </div>
    </dl>
  );
}

function Indicators({ op }: { op: Op }) {
  const pct = op.total.qty > 0 ? Math.min(100, (op.read.qty / op.total.qty) * 100) : 0;
  const missPct = op.total.qty > 0 ? (op.missing.qty / op.total.qty) * 100 : 0;
  return (
    <section className={`${s.card} ${s.metrics}`} aria-labelledby="ind-title">
      <h2 id="ind-title" className={s.cardTitle}>
        Indicadores operacionais
      </h2>
      <dl className={s.tiles} data-cols="5">
        <div>
          <dt>Total lido</dt>
          <dd>
            {fmtQty(op.read.qty)}
            <small>de {fmtQty(op.total.qty)} volumes</small>
          </dd>
        </div>
        <div>
          <dt>Total faltante</dt>
          <dd className={op.missing.qty > 0 ? s.warn : undefined}>
            {fmtQty(op.missing.qty)}
            <small>{(Math.round(missPct * 10) / 10).toLocaleString("pt-BR")}% da carga</small>
          </dd>
        </div>
        <div>
          <dt>Volumes</dt>
          <dd>{fmtQty(op.total.qty)}</dd>
        </div>
        <div>
          <dt>Peso</dt>
          <dd>{kg(op.total.kg)}</dd>
        </div>
        <div className={s.wide}>
          <dt>Valor</dt>
          <dd>{fmtMoney(op.total.value)}</dd>
        </div>
      </dl>
      <span className={s.progress} role="progressbar" aria-label="Volumes lidos" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
        <span style={{ width: `${pct}%` }} />
      </span>
    </section>
  );
}

function Times({ d, op, open, tl }: { d: OpsDetail; op: Op; open: boolean; tl: Timeline | null }) {
  const duration = useClockValue(
    (now) => fmtDuration(((op.endedAt ? new Date(op.endedAt).getTime() : now) - new Date(op.startedAt).getTime()) / 1000),
    d.serverTime,
  );
  const eta = useClockValue((now) => {
    if (!open || !op.etaAt) return "";
    const sec = (new Date(op.etaAt).getTime() - now) / 1000;
    return sec > 0 ? `em ${fmtDuration(sec)}` : "atrasado";
  }, d.serverTime);
  const ago = useClockValue((now) => (op.lastScanAt ? fmtAgo(op.lastScanAt, now) : ""), d.serverTime);
  const rate = perMinute(op.avgSecPerVolume);
  const end = !open ? fmtTime(op.endedAt) : op.missing.qty === 0 ? "Completa" : op.etaAt ? fmtTime(op.etaAt) : "—";
  return (
    <section className={`${s.card} ${s.metrics}`} aria-labelledby="times-title">
      <h2 id="times-title" className={s.cardTitle}>
        Tempos
      </h2>
      <dl className={s.tiles} data-cols="5">
        <div>
          <dt>Duração da carga</dt>
          <dd>{duration}</dd>
        </div>
        <div>
          <dt>Ritmo de operação</dt>
          <dd>{rate ? `${rate} vol/min` : "—"}</dd>
        </div>
        <div>
          <dt>{open ? "Término estimado" : "Término"}</dt>
          <dd>
            {end}
            {open && op.missing.qty > 0 && <small className={eta === "atrasado" ? s.bad : undefined}>{eta || "aguardando bipagens"}</small>}
          </dd>
        </div>
        <div>
          <dt>Última bipagem</dt>
          <dd>
            {op.lastScanAt ? fmtClock(op.lastScanAt) : "—"}
            {ago && <small>{ago}</small>}
          </dd>
        </div>
        <div className={s.hideMobile}>
          <dt>Tempo de operação</dt>
          <dd>
            {tl ? fmtSpan(tl.activeMs) : "—"}
            {tl && <small>{pausesNote(tl)}</small>}
          </dd>
        </div>
      </dl>
    </section>
  );
}

function History({ d, op }: { d: OpsDetail; op: Op }) {
  const rows = useMemo(() => scanRows(d), [d]);
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const pg = Math.min(page, pages);
  const shown = rows.slice((pg - 1) * PER_PAGE, pg * PER_PAGE);
  const pos = (r: Row) => (r.qty === null || r.kind !== "lido" ? "—" : `${fmtQty(r.qty)} / ${fmtQty(op.total.qty)}`);
  const message = (r: Row) => (r.kind === "lido" ? kindOf("lido").text : (r.error ?? kindOf(r.kind).text));
  const codeLink = (c: string) => (
    <Link key={c} href={`/operations/codigo?code=${encodeURIComponent(c)}`} prefetch={false} className={s.code}>
      {c}
    </Link>
  );
  const shot = (r: Row) =>
    r.shotId && (
      <a href={`/scan-shots/${r.shotId}`} target="_blank" rel="noopener" className={s.shot}>
        ver print
      </a>
    );

  return (
    <section className={s.history} aria-labelledby="hist-title">
      <div className={s.histHead}>
        <h2 id="hist-title" className={s.histTitle}>
          Histórico de bipagens
        </h2>
        <span className={s.histNote}>
          <Icon name="alerta" size={16} className={s.warnIcon} /> Intervalos de 1 min ou mais em âmbar
        </span>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon="cargas" title="Nenhuma bipagem ainda">
          As bipagens aparecem aqui assim que o colaborador começar a ler os volumes.
        </EmptyState>
      ) : (
        <>
          <Table caption="Histórico de bipagens, mais recentes primeiro" frameClassName={s.histFrame}>
            <thead>
              <tr>
                <Th className={s.colTime}>Hora</Th>
                <Th className={s.colCode}>Código</Th>
                <Th className={s.colResult}>Resultado</Th>
                <Th>Mensagem original do SSW</Th>
                <Th className={s.colPos}>Posição de leitura</Th>
                <Th num className={s.colGap}>
                  Intervalo
                </Th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => {
                const k = kindOf(r.kind);
                const long = r.intervalSec !== null && r.intervalSec >= LONG_GAP_SEC;
                return (
                  <Tr key={`${r.at}-${i}`}>
                    <Td mono>{fmtClock(r.at)}</Td>
                    <Td mono>{r.codes.length ? r.codes.map((c, j) => [j > 0 && ", ", codeLink(c)]) : "—"}</Td>
                    <Td className={s.colResult}>
                      <Icon name={k.icon} size={20} className={s[k.tone]} label={r.kind === "lido" ? "Lido" : r.kind === "erro" ? "Erro" : k.text} />
                    </Td>
                    <Td className={r.kind === "erro" ? s.errText : undefined}>
                      {message(r)}
                      {shot(r)}
                    </Td>
                    <Td className={s.colPos}>
                      {pos(r)}
                      {r.delta > 1 && <span className={s.muted}> (+{r.delta})</span>}
                    </Td>
                    <Td num className={long ? s.longGap : undefined}>
                      {long && <Icon name="alerta" size={16} />} {gap(r.intervalSec)}
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>

          <ul className={s.histList}>
            {shown.map((r, i) => {
              const k = kindOf(r.kind);
              const long = r.intervalSec !== null && r.intervalSec >= LONG_GAP_SEC;
              return (
                <li key={`m-${r.at}-${i}`}>
                  <Icon name={k.icon} size={20} className={s[k.tone]} label={r.kind === "lido" ? "Lido" : r.kind === "erro" ? "Erro" : k.text} />
                  <span className={s.histMain}>
                    <span className={r.kind === "erro" ? s.errText : undefined}>
                      {message(r)}
                      {shot(r)}
                    </span>
                    <span className={s.histMeta}>
                      {fmtClock(r.at)} · {r.codes.length ? r.codes.map((c, j) => [j > 0 && ", ", codeLink(c)]) : "—"}
                    </span>
                  </span>
                  <span className={long ? `${s.histGap} ${s.longGap}` : s.histGap}>
                    {long && <Icon name="alerta" size={16} />} {gap(r.intervalSec)}
                  </span>
                </li>
              );
            })}
          </ul>

          <Pagination page={pg} pageSize={PER_PAGE} total={rows.length} onPage={setPage} label="Páginas do histórico" />
        </>
      )}
    </section>
  );
}
