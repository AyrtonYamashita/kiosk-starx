import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { api, ApiError, type CatalogApp, type Command, type DeviceDetail, type Profile, type RepoApp, type Screenshot } from "@/lib/api";
import { ago, bytes, configStatusLabel, dateTime, defaultDeviceName, networkLabel, uptime } from "@/lib/format";
import { CircleCheck, CircleX, RefreshCw } from "lucide-react";
import { AssigneeField, DeleteDevice, EditableName, KindSelect, PhoneNumberField, PilotToggle } from "./DeviceForms";
import { MoreInfo } from "./MoreInfo";
import { AppsTable } from "./AppsTable";
import { AppForms, CommandButtons, ManagedAppsStatus } from "./DeviceCommands";
import { DeviceConfig } from "./DeviceConfig";
import { DeviceMapLazy } from "./DeviceMapLazy";
import { DeviceUsage } from "./DeviceUsage";
import { LocationPanel } from "./LocationPanel";
import { RouteProvider } from "./RouteContext";
import { CollapsibleCard } from "@/components/CollapsibleCard";
import { UnderlineTabs } from "@/components/UnderlineTabs";
import { AnimateIcon } from "@animate-ui/react/icons";
import { ArrowLeft } from "@/components/animate-ui/icons/arrow-left";
import { CellSignal, WifiLevel, WifiOff } from "@/components/StatusIcons";
import type { DataUsage, Sim } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Situação da configuração do painel no aparelho, só ícone (com nome acessível), ao lado do título do card. */
function ConfigState({ status }: { status: DeviceDetail["configStatus"] }) {
  const [, label, hint] = configStatusLabel[status];
  const text = `Configuração ${label}: ${hint}`;
  if (status === "applied") return <CircleCheck size={20} strokeWidth={1.75} className="state-ico good" role="img" aria-label={text} />;
  if (status === "error") return <CircleX size={20} strokeWidth={1.75} className="state-ico bad" role="img" aria-label={text} />;
  if (status === "pending" || status === "modified") return <RefreshCw size={20} strokeWidth={1.75} className="state-ico warn" role="img" aria-label={text} />;
  return null;
}

/*
  Página do dispositivo (identidade visual Starx, ver starx-kiosk-brand/BRAND.md § Página do dispositivo):
  mapa da última posição como fundo da tela toda, cards sólidos por cima (raio 28, padding 16, controles 12).
  Esquerda (440 px): estado compacto com o nome editável + abas (Comandos · Leitura SSW · Apps · JSON).
  Direita (440 px): Aparelho, Consumo de dados e Configuração pelo painel, cada um recolhível.
  Centro livre: o marcador e o card da posição (nos celulares, com a aba Rota: o histórico do dia no mapa).
  Texto: títulos de card 15/600, rótulos 12,5 em --soft, valores 13 em --ink; tudo em caixa de frase (sem MAIÚSCULAS).
  Sem localização, sem mapa (fundo --canvas sólido). Celular: mapa no topo e uma folha sólida por cima.
*/
export default async function DevicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // tudo em paralelo: cada ida à API custa uma viagem até a VPS
  let d: DeviceDetail;
  let profiles: Profile[], commands: Command[], screenshots: Screenshot[], repo: RepoApp[], catalog: CatalogApp[];
  try {
    const [detail, p, c, r, cat] = await Promise.all([
      api<DeviceDetail>(`/v1/admin/devices/${id}`),
      api<{ profiles: Profile[] }>("/v1/admin/profiles"),
      api<{ commands: Command[]; screenshots: Screenshot[] }>(`/v1/admin/devices/${id}/commands`),
      api<{ apps: RepoApp[] }>("/v1/admin/apps"),
      api<{ apps: CatalogApp[] }>("/v1/admin/apps-catalog"),
    ]);
    d = detail;
    profiles = p.profiles;
    ({ commands, screenshots } = c);
    repo = r.apps;
    catalog = cat.apps;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  const hw = d.info?.hardware ?? {};
  const bat = d.info?.battery ?? {};
  const net = d.info?.network ?? {};
  const st = d.info?.storage ?? {};
  const mem = d.info?.memory ?? {};
  const app = d.info?.app ?? {};
  const k = d.config?.kiosk;
  const loc = d.info?.location ?? null;
  const locEnabled = d.config?.security?.reportLocation !== false;
  const hasMap = locEnabled && !!loc && typeof loc.lat === "number";
  const siteMode = k?.enabled && k.mode === "web";
  const sims: Sim[] = Array.isArray(d.info?.telephony?.sims) ? d.info.telephony.sims : [];
  const usage = (d.info?.usage ?? null) as DataUsage | null;
  const simNumber = sims.find((s) => s.number)?.number ?? null;

  const netValue =
    net.type === "wifi" ? "Wi-Fi" : net.type === "cellular" && net.cellular?.generation ? [net.cellular.generation, net.cellular.operator].filter(Boolean).join(" · ") : (networkLabel[net.type] ?? net.type ?? "—");

  const phone = d.kind === "phone";
  const tabs = [
    {
      value: "comandos",
      label: "Comandos",
      content: <CommandButtons device={d} screenshots={screenshots} />,
    },
    // celular não lê o SSW: sem a aba
    ...(phone ? [] : [{
      value: "ssw",
      label: "Leitura SSW",
      content: (
        <div className="stack" style={{ gap: 14 }}>
          <div className="stack" style={{ gap: 6 }}>
            <div className="row">
              <strong>Leitura do SSW</strong>
              <span className="badge ok">
                <span className="dot" /> Sempre ligada
              </span>
            </div>
            <span className="muted small">
              Obrigatória em todos os coletores: o app lê a tela do SSW (quem está logado, a carga e as bipagens) e manda para o{" "}
              <Link href={`/operations/${d.id}`}>Acompanhamento</Link>.
            </span>
          </div>
          <PilotToggle id={d.id} pilot={d.pilot} />
        </div>
      ),
    }]),
    // kiosk em modo site: sem a aba de apps instalados
    ...(siteMode
      ? []
      : [
          {
            value: "apps",
            label: "Apps",
            content: (
              <div className="stack" style={{ gap: 10 }}>
                <AppsTable apps={d.apps} />
                <span className="muted small">Lista enviada {ago(d.appsUpdatedAt)}.</span>
                <details>
                  <summary>Instalar ou remover app</summary>
                  <div style={{ marginTop: 8 }}>
                    <AppForms device={d} repo={repo} />
                  </div>
                </details>
              </div>
            ),
          },
        ]),
    {
      value: "json",
      label: "JSON",
      content: (
        <div className="stack" style={{ gap: 8 }}>
          {d.config ? (
            <>
              <span className="muted small">Configuração atual no aparelho, como ele informou no último contato.</span>
              <pre className="json mono">{JSON.stringify(d.config, null, 2)}</pre>
            </>
          ) : (
            <span className="muted small">O aparelho ainda não informou a configuração.</span>
          )}
          <MoreInfo title="Rede, IMEI e revisão da configuração">
            <dl className="kv device-kv">
              <dt>IMEI</dt>
              <dd className="mono">{(hw.imeis ?? []).join(", ") || "—"}</dd>
              {net.wifi && (
                <>
                  <dt>Wi-Fi</dt>
                  <dd>
                    {net.wifi.ssid ?? "(SSID oculto)"} · {net.wifi.rssi} dBm · {net.wifi.frequencyMhz} MHz
                  </dd>
                </>
              )}
              {net.cellular && (
                <>
                  <dt>Dados móveis</dt>
                  <dd>
                    {[net.cellular.generation, net.cellular.operator, net.cellular.dbm != null ? `${net.cellular.dbm} dBm` : null, net.cellular.roaming ? "Em roaming" : null].filter(Boolean).join(" · ") || "—"}
                  </dd>
                </>
              )}
              <dt>IP do aparelho</dt>
              <dd className="mono">{(net.ipAddresses ?? []).join(", ") || "—"}</dd>
              <dt>MAC Wi-Fi</dt>
              <dd className="mono">{net.wifiMac ?? "—"}</dd>
              <dt>IP público</dt>
              <dd className="mono">{d.lastIp ?? "—"}</dd>
              <dt>Temperatura da bateria</dt>
              <dd>{bat.temperatureC ? `${String(bat.temperatureC).replace(".", ",")} °C` : "—"}</dd>
              <dt>Revisão da configuração</dt>
              <dd>
                {d.configRevision !== null ? d.configRevision : "—"}
                {d.configSource ? ` · alterada por ${d.configSource}` : ""}
              </dd>
            </dl>
          </MoreInfo>
          <div className="device-danger">
            <DeleteDevice id={d.id} name={d.name} />
          </div>
        </div>
      ),
    },
  ];

  return (
    <RouteProvider>
      <div className={`device-page wide${hasMap ? " has-map" : ""}`}>
        <AutoRefresh seconds={commands.some((c) => c.status === "pending" || c.status === "sent") ? 2 : 15} />
        {hasMap && <DeviceMapLazy lat={loc.lat} lon={loc.lon} accuracyM={loc.accuracyM} />}

        {/* esquerda (440 px): estado compacto + abas */}
        <div className="device-col device-state">
          <section className="card device-card device-head" aria-label="Estado do aparelho">
            <div className="device-head-top">
              <AnimateIcon animateOnHover animateOnTap asChild>
                <Link href={phone ? "/?tipo=celulares" : "/"} className="device-back" transitionTypes={["nav-back"]} aria-label={phone ? "Voltar para Celulares" : "Voltar para Coletores"} title="Aparelhos">
                  <ArrowLeft size={20} strokeWidth={1.75} aria-hidden />
                </Link>
              </AnimateIcon>
              <EditableName id={d.id} name={d.name} fallback={defaultDeviceName(d.model, d.serial)} />
              <span className="device-conn">
                {!d.online ? (
                  <span className="conn bad">
                    <WifiOff size={20} /> <span>Offline</span>
                  </span>
                ) : net.type === "wifi" && typeof net.wifi?.rssi === "number" ? (
                  <span className="conn">
                    <WifiLevel dbm={net.wifi.rssi} size={20} /> <span className="mono">{String(net.wifi.rssi).replace("-", "−")} dBm</span>
                  </span>
                ) : net.type === "cellular" ? (
                  <span className="conn">
                    <CellSignal cell={net.cellular} size={20} />
                  </span>
                ) : (
                  <span className="conn muted">Online</span>
                )}
              </span>
              <span className="spacer" />
              <span className="device-seen" title={`Último contato: ${dateTime(d.lastSeenAt)}`} suppressHydrationWarning>
                {ago(d.lastSeenAt)}
              </span>
            </div>
            <dl className="device-stats">
              <div>
                <dt>Bateria</dt>
                <dd className={bat.level !== undefined && bat.level < 15 && !bat.charging ? "bad" : undefined}>
                  {bat.level ?? "—"}%{bat.charging ? <span className="device-stat-note"> carregando</span> : null}
                </dd>
              </div>
              <div>
                <dt>Rede</dt>
                <dd>{netValue}</dd>
              </div>
              <div>
                <dt>Disco livre</dt>
                <dd>{bytes(st.freeBytes)}</dd>
              </div>
              <div>
                <dt>Memória livre</dt>
                <dd>{bytes(mem.availBytes)}</dd>
              </div>
            </dl>
          </section>

          <section className="card device-card device-tabs-card">
            <UnderlineTabs tabs={tabs} label="Seções do aparelho" />
          </section>
        </div>

        {/* centro livre: o marcador (no mapa) e o card da posição ou da rota */}
        <LocationPanel deviceId={d.id} location={loc} enabled={locEnabled} routes={phone && hasMap} hasMap={hasMap} />

        {/* direita (440 px): aparelho, consumo e configuração, cada um recolhível */}
        <div className="device-col device-side">
          <CollapsibleCard id="aparelho" title="Aparelho">
            <dl className="kv device-kv">
              <dt>Tipo</dt>
              <dd>
                <KindSelect id={d.id} kind={d.kind} />
              </dd>
              {phone && (
                <>
                  <dt>Responsável</dt>
                  <dd>
                    <AssigneeField key={d.assignee ?? ""} id={d.id} assignee={d.assignee} assignedAt={d.assignedAt} />
                  </dd>
                </>
              )}
              {(phone || sims.length > 0) && (
                <>
                  <dt>Número</dt>
                  <dd>
                    <PhoneNumberField key={d.phoneNumber ?? ""} id={d.id} simNumber={simNumber} phoneNumber={d.phoneNumber} />
                  </dd>
                  <dt>{sims.length > 1 ? "Chips" : "Operadora"}</dt>
                  <dd>
                    {sims.length === 0 ? (
                      <span className="muted">{d.info?.telephony ? "Sem chip" : "—"}</span>
                    ) : (
                      sims.map((s) => (
                        <span key={s.slot} className="device-sub-value">
                          {sims.length > 1 ? `Chip ${s.slot + 1}: ` : ""}
                          {s.carrier ?? "Operadora desconhecida"}
                          {sims.length > 1 && s.number ? ` · ${s.number}` : ""}
                        </span>
                      ))
                    )}
                  </dd>
                </>
              )}
              {phone && (
                <>
                  <dt>Controle</dt>
                  <dd>
                    {d.deviceOwner === true ? (
                      <span className="badge ok">
                        <span className="dot" /> Total
                      </span>
                    ) : d.deviceOwner === false ? (
                      <span className="badge warn" title="O celular não foi configurado zerado: sem bloqueio de desinstalação, Configurações com senha nem modo perdido travado">
                        <span className="dot" /> Só monitorado
                      </span>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </dd>
                </>
              )}
              <dt>Modelo</dt>
              <dd>{[d.manufacturer, d.model].filter(Boolean).join(" ") || "—"}</dd>
              <dt>Serial</dt>
              <dd className="mono">{d.serial ?? "—"}</dd>
              <dt>Android</dt>
              <dd>
                {hw.androidVersion ?? "?"} <span className="muted">(SDK {hw.sdkInt ?? "?"})</span>
              </dd>
              <dt>Patch de segurança</dt>
              <dd>{hw.securityPatch ?? "—"}</dd>
              <dt>Ligado há</dt>
              <dd>{uptime(d.info?.uptimeMs)}</dd>
              <dt>App Starx</dt>
              <dd>
                <span className="mono">{d.appVersion ?? "—"}</span>
                {app.isDeviceOwner === false && !phone && <span className="kv-warn bad">Não é Device Owner</span>}
              </dd>
              {!phone && (
                <>
                  <dt>Usuário no SSW</dt>
                  <dd>{d.sswUser ? <span className="mono">{d.sswUser}</span> : <span className="muted">{d.opsReader ? "Ninguém no SSW" : "Leitura desligada"}</span>}</dd>
                </>
              )}
              <dt>Cadastro</dt>
              <dd>
                {dateTime(d.enrolledAt)}
                {d.enrollmentName ? <span className="muted"> · {d.enrollmentName}</span> : null}
              </dd>
            </dl>
          </CollapsibleCard>

          <CollapsibleCard id="consumo" title="Consumo de dados">
            <DeviceUsage usage={usage} updatedLabel={usage?.at ? `Atualizado ${ago(new Date(usage.at).toISOString())}.` : ""} />
          </CollapsibleCard>

          <CollapsibleCard id="config" title="Configuração pelo painel" aside={<ConfigState status={d.configStatus} />} className="device-config">
            <DeviceConfig device={d} profiles={profiles.map((p) => ({ id: p.id, name: p.name, config: p.config }))} catalog={catalog}>
              {/* perfil sem apps gerenciados: a seção nem aparece */}
              {d.managedApps.length > 0 && (
                <div className="stack" style={{ gap: 8 }}>
                  <h3 className="device-sub">Apps gerenciados pelo perfil</h3>
                  <ManagedAppsStatus device={d} repo={repo} />
                </div>
              )}
            </DeviceConfig>
          </CollapsibleCard>
        </div>
      </div>
    </RouteProvider>
  );
}
