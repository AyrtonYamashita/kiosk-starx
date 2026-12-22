"use client";

import { useActionToast } from "@/components/Toasts";
import Link from "@/components/Link";
import { useActionState, useState } from "react";
import { CircleCheck, CircleX, Info, RefreshCw, SlidersHorizontal } from "lucide-react";
import { ConfigEditor } from "@/components/ConfigEditor";
import { Drawer } from "@/components/Drawer";
import { reapplyConfig, setDeviceConfig, type FormState } from "@/lib/actions";
import { kioskModeLabel } from "@/lib/format";
import type { CatalogApp, DeviceDetail, Json, Profile } from "@/lib/api";

/** Nome das seções da configuração, para "Ajustes só deste aparelho: Kiosk, Tela". */
const SECTION: Record<string, string> = { kiosk: "Kiosk", display: "Tela", appearance: "Aparência", security: "Segurança", apps: "Apps" };

/** Situação da configuração no aparelho, em uma frase com ícone (não só cor). */
function StatusLine({ device }: { device: DeviceDetail }) {
  const s = device.configStatus;
  if (s === "applied")
    return (
      <p className="cfg-status good">
        <CircleCheck size={18} strokeWidth={1.75} aria-hidden /> Aplicada no aparelho
      </p>
    );
  if (s === "pending")
    return (
      <p className="cfg-status warn">
        <RefreshCw size={18} strokeWidth={1.75} aria-hidden /> Esperando o aparelho aplicar (no próximo contato)
      </p>
    );
  if (s === "modified")
    return (
      <p className="cfg-status warn">
        <RefreshCw size={18} strokeWidth={1.75} aria-hidden /> Mudada no próprio aparelho: reaplique para voltar à do painel
      </p>
    );
  if (s === "error")
    return (
      <p className="cfg-status bad">
        <CircleX size={18} strokeWidth={1.75} aria-hidden /> O aparelho recusou{device.applyError ? `: ${device.applyError}` : " a configuração"}
      </p>
    );
  return (
    <p className="cfg-status">
      <Info size={18} strokeWidth={1.75} aria-hidden /> Sem perfil nem ajustes: o aparelho usa a configuração feita nele
    </p>
  );
}

/**
 * Configuração do aparelho pelo painel. No card, só o resumo: situação, perfil, ajustes próprios e o modo do kiosk, com
 * "Editar" e "Reaplicar". O editor abre numa gaveta lateral: o perfil e, por cima dele, os ajustes só deste aparelho
 * (o editor já abre com o perfil aplicado; o que mudar ali vira ajuste do aparelho, o resto segue o perfil).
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
  /** Abaixo do resumo (na página do dispositivo: os apps gerenciados pelo perfil). */
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const r = await setDeviceConfig(prev, form);
    if (r?.ok) setOpen(false);
    return r;
  }, undefined);
  useActionToast(state);
  const [profileId, setProfileId] = useState(device.profileId ?? "");
  const profile = profiles.find((p) => p.id === profileId) ?? null;
  const current = profiles.find((p) => p.id === device.profileId) ?? null;
  const overrides = device.overrides && typeof device.overrides === "object" ? Object.keys(device.overrides) : [];
  const overrideNames = [...new Set(overrides.map((k) => SECTION[k] ?? k))];
  // trocar o perfil no seletor redesenha o editor com o novo perfil como base (os ajustes continuam por cima)
  const editorKey = `${profileId}:${device.appliedAt ?? ""}`;
  const k = device.config?.kiosk;

  return (
    <div className="cfg-summary">
      <StatusLine device={device} />
      {device.applyWarnings.length > 0 && device.configStatus !== "error" && <div className="alert warn small">Avisos do aparelho: {device.applyWarnings.join("; ")}</div>}
      <dl className="kv device-kv">
        <dt>Perfil</dt>
        <dd>{current ? <Link href={`/profiles/${current.id}`}>{current.name}</Link> : <span className="muted">Nenhum</span>}</dd>
        <dt>Ajustes só deste aparelho</dt>
        <dd>{overrideNames.length ? overrideNames.join(", ") : <span className="muted">Nenhum</span>}</dd>
        <dt>Kiosk</dt>
        <dd>
          {!k ? "—" : k.enabled ? (kioskModeLabel[k.mode] ?? k.mode) : "Desligado"}
          {k?.enabled && k.mode === "app" && k.app && <span className="mono device-sub-value">{k.app}</span>}
          {k?.enabled && k.mode === "web" && k.web?.url && <span className="mono device-sub-value">{k.web.url}</span>}
          {k?.enabled && device.info?.app?.kioskActive === false && <span className="kv-warn">Não aplicado</span>}
        </dd>
      </dl>
      {children}
      <div className="cfg-summary-actions">
        <button type="button" className="primary" onClick={() => setOpen(true)}>
          <SlidersHorizontal size={16} strokeWidth={1.75} aria-hidden /> Editar configuração
        </button>
        <form action={reapplyConfig}>
          <input type="hidden" name="id" value={device.id} />
          <button type="submit" title="Manda de novo a configuração do painel (desfaz o que foi mudado no aparelho)">
            <RefreshCw size={16} strokeWidth={1.75} aria-hidden /> Reaplicar
          </button>
        </form>
      </div>

      <Drawer open={open} onClose={() => setOpen(false)} title="Configuração deste aparelho" subtitle={device.name} wide>
        <form action={action} className="stack cfg-drawer-form">
          <input type="hidden" name="id" value={device.id} />
          <section className="cfg-step">
            <h3>1. Perfil</h3>
            <p className="muted small">O perfil vale para vários aparelhos. Mudar o perfil aqui muda só este aparelho de perfil.</p>
            <select name="profileId" value={profileId} onChange={(e) => setProfileId(e.target.value)} aria-label="Perfil">
              <option value="">Sem perfil (só os ajustes abaixo)</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            {profile && (
              <Link href={`/profiles/${profile.id}`} className="small">
                Editar o perfil {profile.name} (muda todos os aparelhos dele)
              </Link>
            )}
          </section>
          <section className="cfg-step">
            <h3>2. Ajustes só deste aparelho</h3>
            <p className="muted small">
              {profile ? `O editor já mostra o perfil ${profile.name}. O que você mudar vira ajuste deste aparelho; o resto continua seguindo o perfil.` : "Sem perfil, o aparelho usa só o que estiver aqui."}
            </p>
            <ConfigEditor
              key={editorKey}
              name="overrides"
              base={profile?.config ?? null}
              initial={device.overrides}
              catalog={catalog}
              hasExistingPin={profile?.config?.security?.pinHash === "<definido>" || (device.overrides as Record<string, Json> | null)?.security?.pinHash === "<definido>"}
            />
          </section>
          {state?.error && <div className="alert error">{state.error}</div>}
          <div className="cfg-drawer-actions">
            <button type="button" onClick={() => setOpen(false)}>
              Cancelar
            </button>
            <button className="primary" disabled={pending}>
              {pending ? "Salvando…" : "Salvar e enviar ao aparelho"}
            </button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
