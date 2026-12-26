"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Card, Drawer, EmptyState, Icon } from "@/ds";
import type { Releases } from "@/lib/api";
import { day, size } from "./format";
import s from "./apps.module.css";

/**
 * Versão atual do app do kiosk (Proto-Apps): nome, data e tamanho, o que mudou (notas de dentro do APK) e os números:
 * coletores na versão atual e em piloto. "Em piloto" abre a lista dos coletores piloto.
 */
export function KioskHero({ data, platform }: { data: Releases; platform: boolean }) {
  const [pilotsOpen, setPilotsOpen] = useState(false);
  const k = data.kiosk;
  const current = k.versions.find((v) => v.versionCode === k.all) ?? null;
  const pilotVersion = k.pilot !== null && k.pilot !== k.all ? (k.versions.find((v) => v.versionCode === k.pilot) ?? null) : null;
  const pilots = data.devices.filter((d) => d.pilot);

  return (
    <>
      <Card className={s.hero}>
        {current ? (
          <>
            <div className={s.heroMain}>
              <span className={s.eyebrow}>Versão atual</span>
              <span className={s.heroName}>
                <span className={s.desktopOnly}>Kiosk </span>
                {current.versionName}
              </span>
              <span className={s.heroMeta}>
                <Badge tone="success">Atual</Badge>
                <span>
                  {day(current.uploadedAt)} · {size(current.sizeBytes)}
                </span>
              </span>
            </div>
            <div className={s.heroNotes}>
              <span className={s.heroNotesTitle}>O que mudou</span>
              {current.notes.length > 0 ? (
                <ul>
                  {current.notes.map((n, i) => (
                    <li key={i}>
                      <Icon name="check" size={16} />
                      {n}
                    </li>
                  ))}
                </ul>
              ) : (
                <span className={s.muted}>Sem notas no APK.</span>
              )}
            </div>
          </>
        ) : (
          <div className={s.heroMain}>
            <span className={s.eyebrow}>Versão atual</span>
            <EmptyState icon="pacote" title="Nenhuma versão publicada para todos ainda">
              {platform ? "Suba o APK abaixo e publique para os coletores." : "Assim que a PStarX publicar, a versão aparece aqui."}
            </EmptyState>
          </div>
        )}
        <dl className={s.heroStats}>
          <div>
            <dt>Coletores em uso</dt>
            <dd className={s.statValue}>{current?.devices ?? 0}</dd>
            <dd className={s.statFoot}>na versão atual</dd>
          </div>
          <div>
            <dt>Em piloto</dt>
            <dd>
              <button type="button" className={s.statButton} onClick={() => setPilotsOpen(true)} aria-label={`${pilots.length} em piloto: ver os coletores`}>
                {pilots.length}
              </button>
            </dd>
            <dd className={s.statFoot}>{pilotVersion ? `testam a ${pilotVersion.versionName}` : "recebem versões de teste"}</dd>
          </div>
        </dl>
      </Card>

      <Drawer open={pilotsOpen} onOpenChange={setPilotsOpen} title="Coletores piloto" width={480}>
        <div className={s.drawerBody}>
          <p className={s.hint}>
            Pilotos recebem primeiro o que for publicado &quot;para os pilotos&quot; (app do kiosk e leitor do SSW). Os outros coletores só recebem quando a
            versão for publicada para todos. Marque um coletor como piloto na página dele.
          </p>
          {pilots.length === 0 ? (
            <EmptyState icon="dispositivos" title="Nenhum coletor piloto" center />
          ) : (
            <ul className={s.pilotList}>
              {pilots.map((d) => {
                const body = (
                  <>
                    <span className={s.pilotName}>{d.name}</span>
                    <span className={s.muted}>
                      {d.tenant ? `${d.tenant} · ` : ""}
                      <span className={s.mono}>{d.appVersion ?? "?"}</span>
                    </span>
                  </>
                );
                return (
                  <li key={d.id}>
                    <Link href={`/devices/${d.id}`} className={s.pilotRow}>
                      {body}
                      <Icon name="seta-direita" size={16} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Drawer>
    </>
  );
}
