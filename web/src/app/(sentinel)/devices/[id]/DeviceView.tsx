"use client";

import { useState } from "react";
import {
  Badge,
  BatteryReading,
  ButtonLink,
  Icon,
  KioskGlyph,
  SignalReading,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  ScrollFade,
} from "@/ds";
import type {
  CatalogApp,
  Command,
  DataUsage,
  DeviceDetail,
  Profile,
  RepoApp,
  Screenshot,
  Sim,
} from "@/lib/api";
import { ago, dateTime, defaultDeviceName } from "@/lib/format";
import { AppsTab } from "./AppsTab";
import { CommandsTab } from "./CommandsTab";
import { DeviceMapLazy } from "./DeviceMapLazy";
import { EditableName } from "./DeviceForms";
import { GeneralTab } from "./GeneralTab";
import { LocationTab, type Loc } from "./LocationTab";
import type { Trip } from "./routeMath";
import s from "./device.module.css";

/*
  Ficha do aparelho (Proto-Dispositivo). Desktop e tablet: o mapa da última posição ocupa o quadro todo; por cima, o
  cabeçalho (voltar, nome editável, estado e leituras, abas) e o painel da aba à direita. Celular: o mapa no topo e
  uma folha por cima com o cabeçalho, as abas e o conteúdo. Sem localização, sem mapa.
  Abas: Geral, Comandos, Apps (só com kiosk em app único ou grade) e Localização. Na Localização dos celulares, tocar num
  trajeto desenha o caminho no mapa (início verde, fim vermelho).
*/
export function DeviceView({
  device: d,
  profiles,
  catalog,
  repo,
  commands,
  screenshots,
}: {
  device: DeviceDetail;
  profiles: Pick<Profile, "id" | "name" | "config">[];
  catalog: CatalogApp[];
  repo: RepoApp[];
  commands: Command[];
  screenshots: Screenshot[];
}) {
  const [tab, setTab] = useState("geral");
  const [trip, setTrip] = useState<Trip | null>(null);

  const phone = d.kind === "phone";
  const net = d.info?.network ?? {};
  const bat = d.info?.battery ?? {};
  const k = d.config?.kiosk;
  const loc = (d.info?.location ?? null) as Loc | null;
  const locEnabled = d.config?.security?.reportLocation !== false;
  // a chave do Android (app 0.5.13+): desligada, a posição é a última de antes
  const locOff = locEnabled && d.info?.locationOn === false;
  const hasMap = locEnabled && !!loc && typeof loc.lat === "number";
  // a aba Apps só existe com o kiosk em app único ou grade de apps
  const appsMode = !!(k?.enabled && (k.mode === "app" || k.mode === "apps"));
  const kioskActive = !!(k?.enabled && d.info?.app?.kioskActive !== false);
  const sims: Sim[] = Array.isArray(d.info?.telephony?.sims)
    ? d.info.telephony.sims
    : [];
  const usage = (d.info?.usage ?? null) as DataUsage | null;
  const person = phone ? d.assignee : d.sswUser;
  const who = [d.name, person].filter(Boolean).join(", ");
  const back = phone ? "/?tipo=celulares" : "/";
  const backLabel = phone ? "Voltar para Celulares" : "Voltar para Coletores";

  return (
    <Tabs
      value={tab}
      onValueChange={(v) => {
        setTab(v);
        // o trajeto só fica no mapa enquanto a aba Localização está aberta
        if (v !== "local") setTrip(null);
      }}
      className={s.page}
      data-device-page=""
      data-map={hasMap ? "on" : "off"}
    >
      {hasMap ? (
        <div className={s.mapSlot}>
          <DeviceMapLazy
            lat={loc.lat}
            lon={loc.lon}
            accuracyM={loc.accuracyM}
            trip={trip}
          />
          <ButtonLink
            href={back}
            variant="secondary"
            icon="seta-esquerda"
            iconOnly
            label={backLabel}
            className={s.mapBack}
          />
        </div>
      ) : (
        <div className={s.noMap} aria-hidden="true">
          <Icon name="localizacao" size={24} />
          <span>
            {locEnabled
              ? "Sem posição para mostrar no mapa"
              : "Localização desligada no perfil"}
          </span>
        </div>
      )}

      <div className={s.overlay}>
        <header className={s.head} data-map-cover="top">
          <div className={s.headTop}>
            <ButtonLink
              href={back}
              variant="secondary"
              icon="seta-esquerda"
              iconOnly
              label={backLabel}
              className={s.headBack}
            />
            <div className={s.titleBlock}>
              <EditableName
                id={d.id}
                name={d.name}
                fallback={defaultDeviceName(d.model, d.serial)}
              />
              <span className={s.titleSub}>
                {[d.serial ? `SN ${d.serial}` : null, person]
                  .filter(Boolean)
                  .join(" · ") || "Sem número de série"}
              </span>
            </div>
            <span className={s.headBadge}>
              {d.online ? (
                <Badge tone="success">Online</Badge>
              ) : (
                <Badge tone="neutral" icon="ponto">
                  Offline
                </Badge>
              )}
              {locOff && (
                <Badge tone="warning" icon="localizacao">
                  Localização desligada
                </Badge>
              )}
            </span>
            <dl className={s.stats}>
              <div className={s.stat}>
                <dt>Conectividade</dt>
                <dd>
                  <SignalReading
                    online={d.online}
                    type={net.type ?? null}
                    rssi={net.wifi?.rssi ?? null}
                    cellular={net.cellular ?? null}
                  />
                </dd>
              </div>
              <div className={s.stat}>
                <dt>Bateria</dt>
                <dd>
                  <BatteryReading
                    pct={bat.level ?? null}
                    charging={bat.charging}
                  />
                </dd>
              </div>
              <div className={s.stat}>
                <dt>Kiosk</dt>
                <dd>
                  {kioskActive ? (
                    <span className={s.kiosk}>
                      <KioskGlyph /> <span>Ativo</span>
                    </span>
                  ) : (
                    <span className={s.muted}>
                      {k?.enabled ? "Não aplicado" : "Desligado"}
                    </span>
                  )}
                </dd>
              </div>
              <div className={`${s.stat} ${s.statSeen}`}>
                <dt>Último sinal</dt>
                <dd title={dateTime(d.lastSeenAt)} suppressHydrationWarning>
                  {ago(d.lastSeenAt)}
                </dd>
              </div>
            </dl>
          </div>
          <TabList aria-label="Seções do aparelho" className={s.tabs}>
            <Tab value="geral">Geral</Tab>
            <Tab value="comandos">Comandos</Tab>
            {appsMode && <Tab value="apps">Apps</Tab>}
            <Tab value="local">Localização</Tab>
          </TabList>
        </header>

        <div className={s.panelRow}>
          <div className={s.panel} data-map-cover="right">
            <TabPanel value="geral" className={s.tabPanel}>
              <ScrollFade
                className={s.tabScroll}
                contentClassName={s.tabContent}
              >
                <GeneralTab
                  device={d}
                  sims={sims}
                  usage={usage}
                  profiles={profiles}
                  catalog={catalog}
                />
              </ScrollFade>
            </TabPanel>
            <TabPanel value="comandos" className={s.tabPanel}>
              <ScrollFade
                className={s.tabScroll}
                contentClassName={s.tabContent}
              >
                <CommandsTab
                  deviceId={d.id}
                  name={d.name}
                  who={who}
                  commands={commands}
                  screenshots={screenshots}
                  oldApp={(d.appVersionCode ?? 0) < 5}
                  appVersion={d.appVersion}
                  pilot={phone ? null : d.pilot}
                />
              </ScrollFade>
            </TabPanel>
            {appsMode && (
              <TabPanel value="apps" className={s.tabPanel}>
                <ScrollFade
                  className={s.tabScroll}
                  contentClassName={s.tabContent}
                >
                  <AppsTab device={d} repo={repo} />
                </ScrollFade>
              </TabPanel>
            )}
            <TabPanel value="local" className={s.tabPanel}>
              <ScrollFade
                className={s.tabScroll}
                contentClassName={s.tabContent}
              >
                <LocationTab
                  deviceId={d.id}
                  location={loc}
                  enabled={locEnabled}
                  deviceOff={locOff}
                  routes={phone && hasMap}
                  trip={trip}
                  onTrip={setTrip}
                />
              </ScrollFade>
            </TabPanel>
          </div>
        </div>
      </div>
    </Tabs>
  );
}
