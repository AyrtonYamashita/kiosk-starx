"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Badge,
  Button,
  DetailRow,
  DetailSection,
  Drawer,
  Field,
  Icon,
  Input,
  Select,
  Tooltip,
  type IconName,
} from "@/ds";
import { ConfigEditor, Setting } from "@/features/config/ConfigEditor";
import {
  reapplyConfig,
  setDeviceConfig,
  setDeviceIdentity,
  type FormState,
} from "@/lib/actions";
import type { CatalogApp, DeviceDetail, Json, Profile } from "@/lib/api";
import { kioskModeLabel } from "@/lib/format";
import { useRun } from "./DeviceForms";
import { deviceSims, lineViews, planGb } from "./simLines";
import s from "./device.module.css";

/** Situação da configuração no aparelho, em uma frase com ícone (não só cor). */
const STATUS: Record<
  DeviceDetail["configStatus"],
  {
    icon: IconName;
    tone: "success" | "warning" | "danger" | "muted";
    text: string;
  }
> = {
  applied: { icon: "sucesso", tone: "success", text: "Aplicada no aparelho" },
  pending: {
    icon: "sincronizar",
    tone: "warning",
    text: "Esperando o aparelho aplicar (no próximo contato)",
  },
  modified: {
    icon: "sincronizar",
    tone: "warning",
    text: "Mudada no próprio aparelho: reaplique para voltar à do painel",
  },
  error: {
    icon: "erro",
    tone: "danger",
    text: "O aparelho recusou a configuração",
  },
  none: {
    icon: "info",
    tone: "muted",
    text: "Sem perfil nem ajustes: o aparelho usa a configuração feita nele",
  },
};

/**
 * Configuração associada (aba Geral): situação, perfil, modo do kiosk e retorno por inatividade, e "Editar
 * configuração". O editor abre num painel lateral: o perfil e, por cima dele, os ajustes só deste aparelho (o que mudar
 * ali vira ajuste do aparelho, o resto segue o perfil); nos celulares, a aba Identidade (usuário, número e franquia).
 * No fim do painel, Reaplicar: manda de novo o que já está salvo no painel.
 */
export function DeviceConfig({
  device,
  profiles,
  catalog,
}: {
  device: DeviceDetail;
  profiles: Pick<Profile, "id" | "name" | "config">[];
  catalog: CatalogApp[];
}) {
  const { run, busy } = useRun();
  const [open, setOpen] = useState(false);
  const [profileId, setProfileId] = useState(device.profileId ?? "");
  const profile = profiles.find((p) => p.id === profileId) ?? null;
  const current = profiles.find((p) => p.id === device.profileId) ?? null;
  // trocar o perfil no seletor redesenha o editor com o novo perfil como base (os ajustes continuam por cima)
  const editorKey = `${profileId}:${device.appliedAt ?? ""}`;
  // identidade do celular (aba Identidade): estado aqui, porque a aba fechada sai da tela e o formulário perde o campo
  const phone = device.kind === "phone";
  const lines = lineViews(device, deviceSims(device));
  const initialIdentity = () => ({
    assignee: device.assignee ?? "",
    lines: Object.fromEntries(
      lines.map((l) => [
        l.slot,
        { number: l.number ?? "", planGb: planGb(l.planMb) },
      ]),
    ) as Record<number, { number: string; planGb: string }>,
  });
  const [identity, setIdentity] = useState(initialIdentity);
  const setLine = (
    slot: number,
    patch: Partial<{ number: string; planGb: string }>,
  ) =>
    setIdentity((x) => ({
      ...x,
      lines: { ...x.lines, [slot]: { ...x.lines[slot], ...patch } },
    }));
  const identityChanged =
    phone && JSON.stringify(identity) !== JSON.stringify(initialIdentity());
  // campos diferentes do perfil (vêm do editor): viram um ícone com dica ao lado do título do painel
  const [changedFields, setChangedFields] = useState<string[]>([]);
  /** salva a configuração e, se mudou, a identidade: um aviso só no fim */
  const save = async (state: FormState, form: FormData): Promise<FormState> => {
    const cfg = await setDeviceConfig(state, form);
    if (cfg?.error || !identityChanged) return cfg;
    return setDeviceIdentity(state, form);
  };
  const reapply = () =>
    void run(
      async (_, f) => {
        try {
          await reapplyConfig(f);
          return { ok: "Configuração reenviada" };
        } catch (e) {
          return {
            error: e instanceof Error ? e.message : "Erro ao reenviar.",
          };
        }
      },
      { id: device.id },
      {
        title: "Configuração reenviada",
        message: "O aparelho aplica no próximo contato.",
      },
    );
  const k = device.config?.kiosk;
  const st = STATUS[device.configStatus];
  const idle =
    k?.enabled && k.mode === "web"
      ? Number(k.web?.inactivityReturnSec ?? 0)
      : 0;

  return (
    <DetailSection title="Configuração associada">
      <p className={`${s.cfgStatus} ${s[`tone-${st.tone}`]}`}>
        <Icon name={st.icon} size={16} />
        <span>
          {st.text}
          {device.configStatus === "error" && device.applyError
            ? `: ${device.applyError}`
            : ""}
        </span>
      </p>
      {device.applyWarnings.length > 0 && device.configStatus !== "error" && (
        <p className={s.warnNote}>
          Avisos do aparelho: {device.applyWarnings.join("; ")}
        </p>
      )}
      <DetailRow label="Perfil">
        {current ? (
          <Link href={`/profiles/${current.id}`} className={s.link}>
            {current.name}
          </Link>
        ) : (
          <span className={s.muted}>Nenhum</span>
        )}
      </DetailRow>
      <DetailRow label="Modo">
        <span className={s.stackEnd}>
          <span>
            {!k
              ? "—"
              : k.enabled
                ? (kioskModeLabel[k.mode] ?? k.mode)
                : "Kiosk desligado"}
          </span>
          {k?.enabled && k.mode === "app" && k.app && (
            <span className={s.subValue}>{k.app}</span>
          )}
          {k?.enabled && k.mode === "web" && k.web?.url && (
            <span className={s.subValue}>{k.web.url}</span>
          )}
          {k?.enabled && device.info?.app?.kioskActive === false && (
            <Badge
              tone="warning"
              title="O aparelho ainda não entrou no modo kiosk"
            >
              Não aplicado
            </Badge>
          )}
        </span>
      </DetailRow>
      <DetailRow label="Retorno por inatividade">
        {k?.enabled && k.mode === "web" ? (
          idle > 0 ? (
            `${idle} s`
          ) : (
            "Nunca"
          )
        ) : (
          <span className={s.muted}>Só no modo site</span>
        )}
      </DetailRow>
      <div className={s.cfgActions}>
        <Drawer
          open={open}
          onOpenChange={(o) => {
            setOpen(o);
            if (o) {
              setProfileId(device.profileId ?? "");
              setIdentity(initialIdentity());
            }
          }}
          title={
            <span className={s.drawerTitle}>
              Configuração deste aparelho
              {changedFields.length > 0 && (
                <Tooltip
                  content={
                    <>
                      Diferente do perfil: {changedFields.join(", ")}. Ao
                      salvar, isso vira ajuste só deste aparelho; o resto
                      continua seguindo o perfil.
                    </>
                  }
                >
                  <button
                    type="button"
                    className={s.diffDot}
                    aria-label={`Diferente do perfil: ${changedFields.join(", ")}`}
                  >
                    <Icon name="info" size={16} />
                  </button>
                </Tooltip>
              )}
            </span>
          }
          description={device.name}
          width={640}
          modalLock
          trigger={
            <Button variant="secondary" icon="configuracoes" block>
              Editar configuração
            </Button>
          }
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => setOpen(false)}
                disabled={busy}
              >
                Cancelar
              </Button>
              <Button type="submit" form="device-config" loading={busy}>
                Salvar e enviar ao aparelho
              </Button>
            </>
          }
        >
          <form
            id="device-config"
            className={s.cfgForm}
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await run(save, new FormData(e.currentTarget), {
                  title: identityChanged
                    ? "Configuração e identidade salvas"
                    : "Configuração enviada",
                  message:
                    "O aparelho aplica a configuração no próximo contato.",
                })
              )
                setOpen(false);
            }}
          >
            <input type="hidden" name="id" value={device.id} />
            {phone && (
              <>
                <input
                  type="hidden"
                  name="assignee"
                  value={identity.assignee}
                />
                {lines.map((l) => (
                  <span key={l.slot} hidden>
                    <input type="hidden" name="slot" value={l.slot} />
                    <input
                      type="hidden"
                      name={`number-${l.slot}`}
                      value={identity.lines[l.slot]?.number ?? ""}
                    />
                    <input
                      type="hidden"
                      name={`planGb-${l.slot}`}
                      value={identity.lines[l.slot]?.planGb ?? ""}
                    />
                  </span>
                ))}
              </>
            )}
            <section className={s.cfgStep}>
              <h3 className={s.cfgStepTitle}>1. Perfil</h3>
              <p className={s.hint}>
                O perfil vale para vários aparelhos. Mudar aqui muda só este
                aparelho de perfil.
              </p>
              <Field label="Perfil">
                <Select
                  name="profileId"
                  value={profileId}
                  onChange={(e) => setProfileId(e.target.value)}
                >
                  <option value="">Sem perfil (só os ajustes abaixo)</option>
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </Field>
              {profile && (
                <Link href={`/profiles/${profile.id}`} className={s.link}>
                  Editar o perfil {profile.name} (muda todos os aparelhos dele)
                </Link>
              )}
            </section>
            <section className={s.cfgStep}>
              <h3 className={s.cfgStepTitle}>2. Ajustes só deste aparelho</h3>
              <p className={s.hint}>
                {profile
                  ? `O editor já mostra o perfil ${profile.name}. O que você mudar vira ajuste deste aparelho; o resto continua seguindo o perfil.`
                  : "Sem perfil, o aparelho usa só o que estiver aqui."}
              </p>
              <ConfigEditor
                key={editorKey}
                name="overrides"
                base={profile?.config ?? null}
                initial={device.overrides}
                catalog={catalog}
                hasExistingPin={
                  profile?.config?.security?.pinHash === "<definido>" ||
                  (device.overrides as Record<string, Json> | null)?.security
                    ?.pinHash === "<definido>"
                }
                onChangedFields={setChangedFields}
                extraTabs={
                  phone
                    ? [
                        {
                          value: "identidade",
                          label: "Identidade",
                          icon: "usuarios",
                          content: (
                            <>
                              <p className={s.identityHint}>
                                Dados deste celular e da linha. Valem só no
                                painel e não vão para o aparelho.
                              </p>
                              <Setting
                                label="Usuário do aparelho"
                                hint="Quem está com o celular. Em branco, fica sem usuário."
                              >
                                <Input
                                  value={identity.assignee}
                                  maxLength={80}
                                  onChange={(e) =>
                                    setIdentity((x) => ({
                                      ...x,
                                      assignee: e.target.value,
                                    }))
                                  }
                                  aria-label="Usuário do aparelho"
                                />
                              </Setting>
                              {lines.map((l) => (
                                <div key={l.slot} className={s.lineGroup}>
                                  {lines.length > 1 && (
                                    <h4 className={s.lineTitle}>
                                      Chip {l.slot + 1}
                                      {l.carrier ? ` · ${l.carrier}` : ""}
                                    </h4>
                                  )}
                                  <Setting
                                    label="Número de telefone"
                                    hint={
                                      l.simNumber
                                        ? `O chip informa ${l.simNumber}. Em branco, vale o do chip.`
                                        : "O chip não informa o número. Com DDD; em branco, fica sem número."
                                    }
                                  >
                                    <Input
                                      mono
                                      inputMode="tel"
                                      value={
                                        identity.lines[l.slot]?.number ?? ""
                                      }
                                      maxLength={32}
                                      placeholder={
                                        l.simNumber ?? "(65) 99999-9999"
                                      }
                                      onChange={(e) =>
                                        setLine(l.slot, {
                                          number: e.target.value,
                                        })
                                      }
                                      aria-label={
                                        lines.length > 1
                                          ? `Número de telefone do chip ${l.slot + 1}`
                                          : "Número de telefone"
                                      }
                                    />
                                  </Setting>
                                  <Setting
                                    label="Franquia de dados"
                                    hint="Dados móveis por mês. Com ela, a ficha mostra o consumo contra a franquia. Em branco, sem franquia."
                                  >
                                    <Input
                                      inputMode="decimal"
                                      value={
                                        identity.lines[l.slot]?.planGb ?? ""
                                      }
                                      placeholder="5"
                                      maxLength={8}
                                      onChange={(e) =>
                                        setLine(l.slot, {
                                          planGb: e.target.value.replace(
                                            /[^0-9.,]/g,
                                            "",
                                          ),
                                        })
                                      }
                                      aria-label={
                                        lines.length > 1
                                          ? `Franquia de dados do chip ${l.slot + 1}, em GB`
                                          : "Franquia de dados, em GB"
                                      }
                                      end={<span className={s.muted}>GB</span>}
                                    />
                                  </Setting>
                                </div>
                              ))}
                            </>
                          ),
                        },
                      ]
                    : []
                }
              />
            </section>
          </form>
          {/* fora do formulário: não salva nada do que está aberto aqui, só reenvia o que já está salvo */}
          <section className={s.reapply}>
            <h3 className={s.cfgStepTitle}>Reaplicar a configuração salva</h3>
            <p className={s.reapplyNote}>
              <Icon name="info" size={16} />
              <span>
                Manda de novo ao aparelho a configuração que já está salva no
                painel: o perfil escolhido na instalação e os ajustes deste
                aparelho já salvos. Serve para desfazer o que foi mudado direto
                no aparelho.{" "}
                <strong>
                  O que você mudou nesta janela e ainda não salvou não vai
                  junto.
                </strong>
              </span>
            </p>
            <Button
              variant="secondary"
              icon="sincronizar"
              onClick={reapply}
              disabled={busy}
            >
              Reaplicar a configuração salva
            </Button>
          </section>
        </Drawer>
      </div>
    </DetailSection>
  );
}
