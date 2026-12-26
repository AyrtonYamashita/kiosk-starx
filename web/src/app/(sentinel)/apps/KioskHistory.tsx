"use client";

import { useState } from "react";
import { Badge, Card, DetailRow, DetailSection, Drawer, EmptyState, Pagination, Table, Td, Th, Tr } from "@/ds";
import type { Releases } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { ClearPilot, DiscardVersion, PublishControls, ScheduleList, WHO, type Schedule } from "./Publish";
import { day, size } from "./format";
import s from "./apps.module.css";

type Version = Releases["kiosk"]["versions"][number];
export type Stage = "all" | "pilot" | "sent" | "old";

const PER = 5;

/** Situação de uma versão: Atual (todos), Piloto, Enviada (no servidor, sem publicar) ou anterior. */
export function StageBadge({ stage, scheduled, sentLabel = "Enviada" }: { stage: Stage; scheduled?: Schedule; sentLabel?: string }) {
  if (stage === "all") return <Badge tone="success">Atual</Badge>;
  if (stage === "pilot") return <Badge tone="info" icon="ponto">Piloto</Badge>;
  if (scheduled)
    return (
      <Badge tone="warning" icon="relogio" title={`Para ${WHO[scheduled.channel]} em ${dateTime(scheduled.runAt)}`}>
        Agendada
      </Badge>
    );
  if (stage === "sent") return <Badge tone="neutral" icon="ponto">{sentLabel}</Badge>;
  return <span className={s.muted}>—</span>;
}

function Reversible({ v }: { v: Version }) {
  return (
    <span className={s.reversible}>
      {v.reversible === true && <Badge tone="success">Pode voltar</Badge>}
      {v.reversible === false && <Badge tone="danger">Não pode voltar</Badge>}
      {v.reversible === null && (
        <Badge tone="neutral" icon="ponto">
          Não informado
        </Badge>
      )}
      {v.reversibleNote && <span className={s.muted}>{v.reversibleNote}</span>}
    </span>
  );
}

/**
 * Histórico de versões do app do kiosk (Proto-Apps): tabela com a situação de cada uma, 5 por página; no celular,
 * cartões. Uma versão abre os detalhes (o que mudou, se pode voltar) e, para quem publica, publicar para os pilotos
 * ou todos (agora ou agendado) e descartar.
 */
export function KioskHistory({ data, canPublish, autoUpdate, narrow }: { data: Releases; canPublish: boolean; autoUpdate: boolean; narrow: boolean }) {
  const k = data.kiosk;
  const [page, setPage] = useState(1);
  const [openCode, setOpenCode] = useState<number | null>(null);
  const scheduled = data.schedules.filter((x) => x.kind === "kiosk" && !x.doneAt);
  const byCode = new Map(k.versions.map((v) => [v.versionCode, v]));
  const label = (ref: string | number) => {
    const v = byCode.get(Number(ref));
    return v ? `Kiosk ${v.versionName}` : String(ref);
  };
  const stageOf = (v: Version): Stage =>
    v.versionCode === k.all ? "all" : v.versionCode === k.pilot ? "pilot" : k.all !== null && v.versionCode < k.all ? "old" : "sent";
  const scheduleOf = (v: Version) => scheduled.find((x) => x.ref === String(v.versionCode));
  const pages = Math.max(1, Math.ceil(k.versions.length / PER));
  const pg = Math.min(page, pages);
  const shown = narrow ? k.versions.slice(0, pg * PER) : k.versions.slice((pg - 1) * PER, pg * PER);
  const open = openCode !== null ? (byCode.get(openCode) ?? null) : null;
  const pilotActive = k.pilot !== null && k.pilot !== k.all;

  return (
    <Card
      className={s.section}
      title="Histórico de versões"
      actions={pilotActive && canPublish ? <ClearPilot kind="kiosk" /> : undefined}
    >
      {!autoUpdate && (
        <p className={s.notice}>
          Atualização automática desligada no servidor (AUTO_UPDATE_APP=false): publicar só muda o APK do QR Code e da instalação por cabo.
        </p>
      )}
      <ScheduleList items={scheduled} label={label} canPublish={canPublish} />
      {k.versions.length === 0 ? (
        <EmptyState icon="pacote" title="Nenhuma versão enviada ainda" center />
      ) : narrow ? (
        <>
          <ul className={s.versionCards}>
            {shown.map((v) => (
              <li key={v.versionCode}>
                <button type="button" className={s.versionCard} onClick={() => setOpenCode(v.versionCode)}>
                  <span className={s.versionCardTop}>
                    <strong className={s.mono}>{v.versionName}</strong>
                    <StageBadge stage={stageOf(v)} scheduled={scheduleOf(v)} />
                  </span>
                  <span className={s.muted}>
                    {day(v.uploadedAt)} · {size(v.sizeBytes)}
                  </span>
                  <span className={s.clamp2}>{v.notes.length ? v.notes.join(" · ") : "Sem notas no APK."}</span>
                </button>
              </li>
            ))}
          </ul>
          {pg < pages && (
            <button type="button" className={s.more} onClick={() => setPage(pg + 1)}>
              Ver mais versões
            </button>
          )}
        </>
      ) : (
        <>
          <Table caption="Histórico de versões do Kiosk">
            <thead>
              <tr>
                <Th className={s.colVersion}>Versão</Th>
                <Th className={s.colDate}>Data</Th>
                <Th className={s.colSize}>Tamanho</Th>
                <Th>O que mudou</Th>
                <Th className={s.colCount} num>
                  Aparelhos
                </Th>
                <Th className={s.colStage}>Situação</Th>
              </tr>
            </thead>
            <tbody>
              {shown.map((v) => (
                <Tr key={v.versionCode} interactive onClick={() => setOpenCode(v.versionCode)}>
                  <Td>
                    <button
                      type="button"
                      className={s.rowBtn}
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenCode(v.versionCode);
                      }}
                    >
                      {v.versionName}
                    </button>
                  </Td>
                  <Td>{day(v.uploadedAt)}</Td>
                  <Td muted>{size(v.sizeBytes)}</Td>
                  <Td truncate>{v.notes.length ? v.notes.join(" · ") : <span className={s.muted}>Sem notas no APK.</span>}</Td>
                  <Td num>{v.devices}</Td>
                  <Td>
                    <StageBadge stage={stageOf(v)} scheduled={scheduleOf(v)} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          {k.versions.length > PER && <Pagination className={s.pager} page={pg} pageSize={PER} total={k.versions.length} onPage={setPage} label="Páginas das versões" />}
        </>
      )}

      <Drawer
        open={!!open}
        onOpenChange={(o) => !o && setOpenCode(null)}
        title={open ? `Kiosk ${open.versionName}` : "Versão"}
        width={520}
        footer={
          open && canPublish && (k.all === null || open.versionCode > k.all) ? (
            <div className={s.drawerFoot}>
              <PublishControls
                kind="kiosk"
                refValue={String(open.versionCode)}
                label={`Kiosk ${open.versionName}`}
                showPilot={stageOf(open) !== "pilot"}
                onDone={() => setOpenCode(null)}
                extra={
                  stageOf(open) === "sent" ? <DiscardVersion code={open.versionCode} label={`Kiosk ${open.versionName}`} onDone={() => setOpenCode(null)} /> : undefined
                }
              />
            </div>
          ) : undefined
        }
      >
        {open && (
          <div className={s.drawerBody}>
            <DetailSection title="Versão">
              <DetailRow label="Situação">
                <StageBadge stage={stageOf(open)} scheduled={scheduleOf(open)} />
              </DetailRow>
              <DetailRow label="Versão" mono>
                {open.versionName} (build {open.versionCode})
              </DetailRow>
              <DetailRow label="Enviada">
                {dateTime(open.uploadedAt)}
                {open.uploadedBy ? ` por ${open.uploadedBy}` : ""}
              </DetailRow>
              <DetailRow label="Tamanho">{size(open.sizeBytes)}</DetailRow>
              <DetailRow label="Coletores nela">{open.devices}</DetailRow>
              <DetailRow label="SHA-256" mono>
                <span className={s.hash}>{open.sha256}</span>
              </DetailRow>
            </DetailSection>
            <section className={s.drawerSection}>
              <h3 className={s.drawerTitle}>O que mudou</h3>
              {open.notes.length ? (
                <ul className={s.noteList}>
                  {open.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              ) : (
                <p className={s.hint}>Sem notas no APK.</p>
              )}
            </section>
            <section className={s.drawerSection}>
              <h3 className={s.drawerTitle}>Voltar à versão anterior</h3>
              <Reversible v={open} />
            </section>
            <ScheduleList items={scheduled.filter((x) => x.ref === String(open.versionCode))} label={label} canPublish={canPublish} />
          </div>
        )}
      </Drawer>
    </Card>
  );
}
