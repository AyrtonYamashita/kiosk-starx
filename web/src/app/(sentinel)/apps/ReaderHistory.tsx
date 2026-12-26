"use client";

import { useState } from "react";
import { Badge, Card, DetailRow, DetailSection, Drawer, EmptyState, Table, Td, Th, Tr } from "@/ds";
import type { Releases } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { StageBadge, type Stage } from "./KioskHistory";
import { ClearPilot, PublishControls, ScheduleList } from "./Publish";
import { day } from "./format";
import s from "./apps.module.css";

/**
 * Histórico do leitor do SSW (Proto-Tenant-Apps): o leitor chega com o deploy da API e só vai aos coletores quando
 * é publicado (pilotos ou todos). Pode voltar sempre: publique de novo um leitor anterior.
 */
export function ReaderHistory({ data, canPublish, narrow }: { data: Releases; canPublish: boolean; narrow: boolean }) {
  const r = data.reader;
  const [openRef, setOpenRef] = useState<string | null>(null);
  const byRef = new Map(r.versions.map((v) => [v.sha256, v]));
  const name = (sha: string | null) => (sha ? (byRef.get(sha)?.version ?? sha.slice(0, 10)) : "—");
  const allSeen = byRef.get(r.all ?? "")?.firstSeenAt ?? "";
  const stageOf = (sha: string, seen: string): Stage => (sha === r.all ? "all" : sha === r.pilot ? "pilot" : seen < allSeen ? "old" : "sent");
  const scheduled = data.schedules.filter((x) => x.kind === "reader" && !x.doneAt);
  const open = openRef ? (byRef.get(openRef) ?? null) : null;
  const pilotActive = r.pilot !== null && r.pilot !== r.all;

  return (
    <Card
      className={s.section}
      title="Histórico do leitor SSW"
      subtitle="O leitor entra na página do SSW nos coletores, sem atualizar o app"
      actions={pilotActive && canPublish ? <ClearPilot kind="reader" /> : undefined}
    >
      <ScheduleList items={scheduled} label={(ref) => `leitor ${name(ref)}`} canPublish={canPublish} />
      {r.versions.length === 0 ? (
        <EmptyState icon="pacote" title="Nenhum leitor recebido ainda" center />
      ) : narrow ? (
        <ul className={s.versionCards}>
          {r.versions.map((v) => (
            <li key={v.sha256}>
              <button type="button" className={s.versionCard} onClick={() => setOpenRef(v.sha256)}>
                <span className={s.versionCardTop}>
                  <strong className={s.mono}>{v.version ?? v.sha256.slice(0, 10)}</strong>
                  <StageBadge stage={stageOf(v.sha256, v.firstSeenAt)} sentLabel="Disponível" />
                </span>
                <span className={s.muted}>Chegou em {day(v.firstSeenAt)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Table caption="Histórico do leitor do SSW">
          <thead>
            <tr>
              <Th className={s.colVersion}>Versão</Th>
              <Th className={s.colDate}>Chegou em</Th>
              <Th>Identificador</Th>
              <Th className={s.colStage}>Situação</Th>
            </tr>
          </thead>
          <tbody>
            {r.versions.map((v) => (
              <Tr key={v.sha256} interactive onClick={() => setOpenRef(v.sha256)}>
                <Td>
                  <button
                    type="button"
                    className={s.rowBtn}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenRef(v.sha256);
                    }}
                  >
                    {v.version ?? v.sha256.slice(0, 10)}
                  </button>
                </Td>
                <Td>{day(v.firstSeenAt)}</Td>
                <Td mono muted>
                  {v.sha256.slice(0, 10)}
                  {v.sha256 === r.deployed && (
                    <Badge tone="neutral" icon="ponto" className={s.inlineBadge}>
                      No deploy atual
                    </Badge>
                  )}
                </Td>
                <Td>
                  <StageBadge stage={stageOf(v.sha256, v.firstSeenAt)} sentLabel="Disponível" />
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      <p className={s.hint}>Um leitor novo vem com o deploy da API e só chega aos coletores quando é publicado aqui. Pode voltar sempre: publique de novo um anterior.</p>

      <Drawer
        open={!!open}
        onOpenChange={(o) => !o && setOpenRef(null)}
        title={open ? `Leitor ${open.version ?? open.sha256.slice(0, 10)}` : "Leitor"}
        width={520}
        footer={
          open && canPublish && open.sha256 !== r.all ? (
            <div className={s.drawerFoot}>
              <PublishControls
                kind="reader"
                refValue={open.sha256}
                label={`leitor ${open.version ?? open.sha256.slice(0, 10)}`}
                showPilot={open.sha256 !== r.pilot}
                onDone={() => setOpenRef(null)}
              />
            </div>
          ) : undefined
        }
      >
        {open && (
          <div className={s.drawerBody}>
            <DetailSection title="Leitor">
              <DetailRow label="Situação">
                <StageBadge stage={stageOf(open.sha256, open.firstSeenAt)} sentLabel="Disponível" />
              </DetailRow>
              <DetailRow label="Versão" mono>
                {open.version ?? "não informada"}
              </DetailRow>
              <DetailRow label="Chegou com o deploy de">{dateTime(open.firstSeenAt)}</DetailRow>
              <DetailRow label="No deploy atual">{open.sha256 === r.deployed ? "Sim" : "Não"}</DetailRow>
              <DetailRow label="SHA-256" mono>
                <span className={s.hash}>{open.sha256}</span>
              </DetailRow>
            </DetailSection>
            <ScheduleList items={scheduled.filter((x) => x.ref === open.sha256)} label={(ref) => `leitor ${name(ref)}`} canPublish={canPublish} />
          </div>
        )}
      </Drawer>
    </Card>
  );
}
