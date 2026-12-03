"use client";

import { useActionToast } from "@/components/Toasts";
import Link from "@/components/Link";
import { useActionState, useState } from "react";
import { ConfigEditor } from "@/components/ConfigEditor";
import { reapplyConfig, setDeviceConfig } from "@/lib/actions";
import type { CatalogApp, DeviceDetail, Json, Profile } from "@/lib/api";

/**
 * Configuração do aparelho pelo painel: o perfil e, por cima dele, os ajustes só deste aparelho. O editor abre com
 * o perfil já aplicado; o que for mudado aqui (ex.: só o site) vira ajuste do aparelho, e o resto segue o perfil.
 */
export function DeviceConfig({
  device,
  profiles,
  catalog,
  children,
}: {
  device: DeviceDetail;
  profiles: Pick<Profile, "id" | "name" | "config">[];
  catalog: CatalogApp[];
  /** Mostrado entre o editor e o botão de salvar (na página do dispositivo: os apps gerenciados pelo perfil). */
  children?: React.ReactNode;
}) {
  const [state, action, pending] = useActionState(setDeviceConfig, undefined);
  useActionToast(state);
  const [profileId, setProfileId] = useState(device.profileId ?? "");
  const profile = profiles.find((p) => p.id === profileId) ?? null;
  // trocar o perfil no seletor redesenha o editor com o novo perfil como base (os ajustes continuam por cima)
  const hasOverrides = !!device.overrides && typeof device.overrides === "object" && Object.keys(device.overrides as object).length > 0;
  const editorKey = `${profileId}:${device.appliedAt ?? ""}`;

  return (
    <div className="stack device-config-body">
      {device.configStatus === "error" && <div className="alert error">O aparelho recusou a configuração{device.applyError ? `: ${device.applyError}` : "."}</div>}
      {device.applyWarnings.length > 0 && device.configStatus !== "error" && (
        <div className="alert warn small">Avisos do aparelho: {device.applyWarnings.join("; ")}</div>
      )}

      <form action={action} className="stack device-config-form">
        <input type="hidden" name="id" value={device.id} />
        <div className="stack" style={{ gap: 6 }}>
          <label>
            Perfil
            <select name="profileId" value={profileId} onChange={(e) => setProfileId(e.target.value)}>
              <option value="">— Sem perfil (o aparelho usa só os ajustes abaixo)</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {profile && (
            <Link href={`/profiles/${profile.id}`} className="small" title="Vale para todos os aparelhos do perfil">
              Editar o perfil {profile.name}
            </Link>
          )}
        </div>

        {/* ajustes por cima do perfil: recolhidos quando há perfil (o canvas mostra só o perfil e os apps) */}
        <details className="config-overrides" open={!profile || !!hasOverrides}>
          <summary>Ajustes só deste aparelho{hasOverrides ? " (há ajustes)" : ""}</summary>
        <ConfigEditor
          key={editorKey}
          name="overrides"
          base={profile?.config ?? null}
          initial={device.overrides}
          catalog={catalog}
          hasExistingPin={profile?.config?.security?.pinHash === "<definido>" || (device.overrides as Record<string, Json> | null)?.security?.pinHash === "<definido>"}
        />
        </details>

        {children}
        {state?.error && <div className="alert error">{state.error}</div>}
        <div className="device-config-actions">
          <button className="primary" disabled={pending}>
            {pending ? "Salvando…" : "Salvar configuração deste aparelho"}
          </button>
          <button type="submit" formAction={reapplyConfig}>
            Reaplicar configuração do painel
          </button>
        </div>
      </form>
    </div>
  );
}
