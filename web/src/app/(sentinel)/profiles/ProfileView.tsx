"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button, ButtonLink, ConfirmDialog, Drawer, Icon, Input, useToast } from "@/ds";
import { ConfigEditor, Setting } from "@/features/config/ConfigEditor";
import { deleteProfile, saveProfile, type FormState } from "@/lib/actions";
import type { CatalogApp, Json, Profile, RepoApp } from "@/lib/api";
import { useRun } from "../devices/[id]/DeviceForms";
import { ModeBadge } from "./mode";
import s from "./profiles.module.css";

/**
 * Ponto de partida de um perfil novo. A localização nasce desligada (LGPD: minimização): o cliente liga só onde
 * precisar. Perfis existentes não mudam (o padrão do editor e do app continua "ligado" para quem não tem o campo).
 */
const NEW_PROFILE_CONFIG = { security: { reportLocation: false } };

const devicesLabel = (n: number) => `${n} ${n === 1 ? "aparelho" : "aparelhos"}`;

type Props = { profile: Profile | null; catalog: CatalogApp[]; repo: RepoApp[]; justCreated?: boolean };

/** Perfil aberto (Proto-Perfis). Descartar recomeça o formulário do que está gravado. */
export function ProfileView(props: Props) {
  const [round, setRound] = useState(0);
  return <ProfileForm key={round} {...props} onDiscard={() => setRound((r) => r + 1)} />;
}

/**
 * Cabeçalho com voltar, nome, modo, quantos aparelhos usam (abre a lista), a situação (tudo salvo, alterações não
 * salvas, JSON inválido) e Descartar / Salvar; embaixo o editor (Kiosk, Tela, Segurança, JSON e Identificação).
 * No celular, Descartar e Salvar ficam numa barra presa embaixo.
 */
function ProfileForm({ profile, catalog, repo, justCreated, onDiscard }: Props & { onDiscard: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const { run } = useRun();
  const [name, setName] = useState(profile?.name ?? "");
  const [description, setDescription] = useState(profile?.description ?? "");
  const [editor, setEditor] = useState<{ out: string; jsonInvalid: boolean } | null>(null);
  // o primeiro JSON que o editor devolve é o gravado: comparar com ele diz se há alterações
  const [baseline, setBaseline] = useState<string | null>(null);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const onState = useCallback((st: { out: string; jsonInvalid: boolean }) => {
    setEditor(st);
    setBaseline((b) => b ?? st.out);
  }, []);

  const devices = profile?.devices ?? 0;
  const jsonInvalid = editor?.jsonInvalid ?? false;
  const dirty =
    !profile ||
    name !== profile.name ||
    description !== (profile.description ?? "") ||
    (editor !== null && baseline !== null && editor.out !== baseline);
  const live = (editor ? JSON.parse(editor.out) : (profile?.config ?? NEW_PROFILE_CONFIG)) as Record<string, Json>;

  const [, action, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const r = await saveProfile(prev, form);
    if (r?.error) toast.show({ tone: "danger", title: "Não foi possível salvar", message: r.error });
    else if (r?.ok)
      toast.show({
        tone: "success",
        title: "Perfil salvo",
        message: devices
          ? `${devicesLabel(devices)} ${devices === 1 ? "recebe" : "recebem"} a nova configuração no próximo contato.`
          : "Nenhum aparelho usa este perfil ainda.",
      });
    return r;
  }, undefined);

  // perfil recém-criado: o aviso e o endereço sem ?salvo
  const told = useRef(false);
  useEffect(() => {
    if (!justCreated || !profile || told.current) return;
    told.current = true;
    toast.show({ tone: "success", title: "Perfil criado", message: "Atribua aparelhos na lista de Aparelhos ou na página do aparelho." });
    router.replace(`/profiles/${profile.id}`, { scroll: false });
  }, [justCreated, profile, router, toast]);

  // sair da página (recarregar, fechar a aba) com alterações pergunta antes
  useEffect(() => {
    if (!dirty || (!profile && !name.trim())) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, profile, name]);

  const statusText = jsonInvalid ? "JSON inválido" : dirty ? (profile ? "Alterações não salvas" : "Não salvo") : "Tudo salvo";
  const status = jsonInvalid ? (
    <Badge tone="danger">{statusText}</Badge>
  ) : dirty ? (
    <Badge tone="warning">{statusText}</Badge>
  ) : (
    <Badge tone="success">{statusText}</Badge>
  );
  const buttons = (
    <>
      {profile ? (
        <Button variant="secondary" disabled={(!dirty && !jsonInvalid) || pending} onClick={onDiscard}>
          Descartar
        </Button>
      ) : (
        <ButtonLink variant="secondary" href="/profiles">
          Cancelar
        </ButtonLink>
      )}
      <Button type="submit" icon="check" loading={pending} disabled={!!profile && !dirty && !jsonInvalid}>
        {profile ? "Salvar" : "Criar perfil"}
      </Button>
    </>
  );

  return (
    <div className={s.page}>
      <form
        action={action}
        className={s.form}
        onSubmit={(e) => {
          if (jsonInvalid) {
            e.preventDefault();
            toast.show({ tone: "danger", title: "Não foi possível salvar", message: "Corrija o JSON antes de salvar." });
          } else if (!name.trim()) {
            e.preventDefault();
            toast.show({ tone: "danger", title: "Dê um nome ao perfil", message: "O nome fica na aba Identificação." });
          }
        }}
      >
        {profile && <input type="hidden" name="id" value={profile.id} />}
        <input type="hidden" name="name" value={name.trim()} />
        <input type="hidden" name="description" value={description.trim()} />
        {/* apps gerenciados: os do repositório escolhidos no modo; o editor grava em managedApp */}
        <input type="hidden" name="managedAppsPresent" value="1" />

        <header className={s.head}>
          <ButtonLink href="/profiles" variant="secondary" icon="seta-esquerda" iconOnly label="Voltar para Perfis" className={s.back} />
          <div className={s.titleBlock}>
            <div className={s.titleRow}>
              <h1 className={s.title}>{name.trim() || profile?.name || "Novo perfil"}</h1>
              <ModeBadge config={live} />
            </div>
            <span className={s.sub}>
              {!profile ? (
                "Ainda não salvo"
              ) : devices ? (
                <button type="button" className={s.devicesBtn} onClick={() => setDevicesOpen(true)}>
                  {devicesLabel(devices)} {devices === 1 ? "usa" : "usam"} este perfil
                </button>
              ) : (
                "Nenhum aparelho usa este perfil"
              )}
              {profile && <span className={s.mobileStatus} data-tone={jsonInvalid ? "danger" : dirty ? "warning" : undefined}> · {statusText}</span>}
            </span>
          </div>
          <div className={s.headStatus} role="status">
            {status}
          </div>
          <div className={s.headActions}>{buttons}</div>
        </header>

        <div className={s.editorCard}>
          <ConfigEditor
            name="config"
            initial={profile?.config ?? NEW_PROFILE_CONFIG}
            catalog={catalog}
            hasExistingPin={profile?.config?.security?.pinHash === "<definido>"}
            repo={repo.map((a) => ({ packageName: a.packageName, label: a.label, version: a.versions[0]?.versionName ?? null }))}
            managedField="managedApp"
            initialTab={profile ? "kiosk" : "identificacao"}
            onState={onState}
            extraTabs={[
              {
                value: "identificacao",
                label: "Identificação",
                icon: "editar",
                content: (
                  <>
                    <Setting label="Nome do perfil" hint="Aparece na lista de perfis e na página dos aparelhos.">
                      <Input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        maxLength={80}
                        placeholder="Ex.: Expedição"
                        aria-label="Nome do perfil"
                        aria-required
                      />
                    </Setting>
                    <Setting label="Descrição" hint="Opcional. Só aparece no painel.">
                      <Input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} placeholder="Opcional" aria-label="Descrição" />
                    </Setting>
                    {profile && (
                      <Setting
                        label="Excluir perfil"
                        hint={
                          devices
                            ? `Os ${devicesLabel(devices)} ficam sem perfil e continuam com a configuração que já têm.`
                            : "Nenhum aparelho usa este perfil."
                        }
                      >
                        <div className={s.dangerRow}>
                        <ConfirmDialog
                          title={`Excluir o perfil ${profile.name}?`}
                          description={
                            devices
                              ? `Os ${devicesLabel(devices)} ficam sem perfil e continuam com a configuração que já têm.`
                              : "Nenhum aparelho usa este perfil."
                          }
                          tone="danger"
                          confirmLabel="Excluir"
                          onConfirm={async () => {
                            if (await run(deleteProfile, { id: profile.id }, { title: "Perfil excluído" })) router.push("/profiles");
                          }}
                          trigger={
                            <Button variant="secondary" icon="lixeira" className={s.danger}>
                              Excluir perfil
                            </Button>
                          }
                        />
                        </div>
                      </Setting>
                    )}
                  </>
                ),
              },
            ]}
          />
        </div>

        <div className={s.mobileBar}>{buttons}</div>
      </form>

      {profile && (
        <Drawer open={devicesOpen} onOpenChange={setDevicesOpen} title="Aparelhos com este perfil" description={profile.name} width={420}>
          <ul className={s.devList}>
            {(profile.deviceList ?? []).map((d) => {
              const body = (
                <>
                  <Icon name="dispositivos" size={18} className={s.devIcon} />
                  <span className={s.devText}>
                    <span className={s.devName}>{d.name}</span>
                    {d.serial && <span className={s.devSerial}>SN {d.serial}</span>}
                  </span>
                </>
              );
              return (
                <li key={d.id}>
                  <Link href={`/devices/${d.id}`} className={s.devItem}>
                    {body}
                    <Icon name="seta-direita" size={16} className={s.devChev} />
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className={s.devHint}>Para trocar o perfil de um aparelho, use a seleção em lote na lista de Aparelhos ou a página do aparelho.</p>
        </Drawer>
      )}
    </div>
  );
}
