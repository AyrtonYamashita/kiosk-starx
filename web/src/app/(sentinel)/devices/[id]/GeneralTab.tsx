"use client";

import { Badge, DetailRow, DetailSection } from "@/ds";
import type {
  CatalogApp,
  DataUsage,
  DeviceDetail,
  Profile,
  Sim,
} from "@/lib/api";
import { ago, dateTime } from "@/lib/format";
import { CycleText } from "./CycleText";
import { DeviceConfig } from "./DeviceConfig";
import { DeleteDevice } from "./DeviceForms";
import { MobileNetwork } from "./MobileNetwork";
import s from "./device.module.css";

/**
 * Aba Geral, na ordem do Proto-Dispositivo: Aparelho, Rede móvel (só celulares), Identificação, Estado, Detalhes
 * técnicos e Configuração associada. No fim, remover do painel.
 */
export function GeneralTab({
  device: d,
  sims,
  usage,
  profiles,
  catalog,
}: {
  device: DeviceDetail;
  sims: Sim[];
  usage: DataUsage | null;
  profiles: Pick<Profile, "id" | "name" | "config">[];
  catalog: CatalogApp[];
}) {
  const phone = d.kind === "phone";
  const hw = d.info?.hardware ?? {};
  const net = d.info?.network ?? {};
  const bat = d.info?.battery ?? {};
  const screenOn =
    typeof d.info?.screenOn === "boolean" ? (d.info.screenOn as boolean) : null;
  return (
    <div className={s.general}>
      <DetailSection title="Aparelho">
        <DetailRow label="Modelo">
          {[d.manufacturer, d.model].filter(Boolean).join(" ") || "—"}
        </DetailRow>
        <DetailRow label="Android">
          {hw.androidVersion ?? d.androidVersion ?? "—"}
        </DetailRow>
        <DetailRow label="Série" mono>
          {d.serial ? `SN ${d.serial}` : "—"}
        </DetailRow>
        <DetailRow label="Aplicativo Kiosk" mono>
          {d.appVersion ?? "—"}
        </DetailRow>
      </DetailSection>

      {phone && <MobileNetwork device={d} sims={sims} usage={usage} />}

      <DetailSection title="Identificação">
        <DetailRow label="Nome">{d.name}</DetailRow>
        {phone ? (
          <DetailRow label="Usuário">
            {d.assignee ?? <span className={s.muted}>Sem usuário</span>}
          </DetailRow>
        ) : (
          <DetailRow label="Usuário" mono={!!d.sswUser}>
            {d.sswUser ?? <span className={s.muted}>Ninguém no SSW</span>}
          </DetailRow>
        )}
        {/* a unidade vem da filial do SSW, então só os coletores têm */}
        {!phone && (
          <DetailRow label="Unidade">
            {d.sswBranch ?? <span className={s.muted}>—</span>}
          </DetailRow>
        )}
      </DetailSection>

      <DetailSection title="Estado">
        <DetailRow label="Conexão">
          {d.online ? (
            <Badge tone="success">Online</Badge>
          ) : (
            <Badge tone="neutral" icon="ponto">
              Offline
            </Badge>
          )}
        </DetailRow>
        <DetailRow label="Último sinal">
          <span title={dateTime(d.lastSeenAt)} suppressHydrationWarning>
            {ago(d.lastSeenAt)}
          </span>
        </DetailRow>
        <DetailRow label="Tela">
          {screenOn === null ? "—" : screenOn ? "Acesa" : "Apagada"}
        </DetailRow>
      </DetailSection>

      <DetailSection title="Detalhes técnicos">
        <DetailRow label="IMEI" mono>
          <CycleText items={hw.imeis ?? []} />
        </DetailRow>
        <DetailRow label="MAC Wi-Fi" mono>
          {net.wifiMac ?? "—"}
        </DetailRow>
        <DetailRow label="Temperatura da bateria">
          {bat.temperatureC
            ? `${String(bat.temperatureC).replace(".", ",")} °C`
            : "—"}
        </DetailRow>
        <DetailRow label="IP" mono>
          {(net.ipAddresses ?? []).join(", ") || d.lastIp || "—"}
        </DetailRow>
      </DetailSection>

      <DeviceConfig device={d} profiles={profiles} catalog={catalog} />

      <div className={s.generalFoot}>
        <DeleteDevice id={d.id} name={d.name} />
      </div>
    </div>
  );
}
