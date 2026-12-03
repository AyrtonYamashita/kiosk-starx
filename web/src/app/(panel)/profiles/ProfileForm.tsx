"use client";

import Link from "@/components/Link";
import { useActionToast } from "@/components/Toasts";
import { useActionState } from "react";
import { ChevronLeft, Globe, LayoutGrid, Save, Smartphone } from "lucide-react";
import { ConfigEditor } from "@/components/ConfigEditor";
import { PageHeader } from "@/components/PageHeader";
import { saveProfile } from "@/lib/actions";
import type { CatalogApp, Profile, RepoApp } from "@/lib/api";

/**
 * Ponto de partida de um perfil novo. A localização nasce desligada (LGPD: minimização, .lgpd/kit-cliente/lia-modelos/
 * localizacao-coletores.md): o cliente liga só onde precisar. Perfis existentes não mudam (o padrão geral do editor e
 * do app continua "ligado" para quem não tem o campo gravado).
 */
const NEW_PROFILE_CONFIG = { security: { reportLocation: false } };

const MODE = { web: { label: "Site", Icon: Globe }, app: { label: "App único", Icon: Smartphone }, apps: { label: "Grade de apps", Icon: LayoutGrid } } as const;

/**
 * Perfil (canvas "Perfil-*"): cabeçalho com voltar, modo e quantos aparelhos usam o perfil, Descartar e Salvar;
 * card Identificação; o editor com as abas Kiosk, Tela, Segurança e JSON; e os apps gerenciados do repositório.
 */
export function ProfileForm({ profile, catalog, repo, justSaved }: { profile: Profile | null; catalog: CatalogApp[]; repo: RepoApp[]; justSaved?: boolean }) {
  const [state, action, pending] = useActionState(saveProfile, justSaved ? { ok: "Perfil criado." } : undefined);
  useActionToast(state);
  const mode = MODE[(profile?.config?.kiosk?.mode as keyof typeof MODE) ?? "apps"] ?? MODE.apps;
  const devices = profile?.devices ?? 0;
  return (
    <form id="profile-form" action={action} className="stack">
      <PageHeader
        back={
          <Link href="/profiles" transitionTypes={["nav-back"]}>
            <ChevronLeft size={16} strokeWidth={2} aria-hidden /> <span className="back-label">Perfis</span>
          </Link>
        }
        title={profile?.name ?? "Novo perfil"}
        aside={
          profile && (
            <>
              <span className="profile-mode">
                <mode.Icon size={16} strokeWidth={1.75} aria-hidden /> {mode.label}
              </span>
              <span>
                {devices} {devices === 1 ? "aparelho" : "aparelhos"}
                <span className="t-desk"> {devices === 1 ? "usa" : "usam"} este perfil</span>
              </span>
            </>
          )
        }
        actions={
          <>
            <Link href={profile ? `/profiles/${profile.id}` : "/profiles"} className="button">
              <span className="t-desk">Descartar alterações</span>
              <span className="t-mob">Descartar</span>
            </Link>
            <button className="primary" disabled={pending}>
              <Save size={18} strokeWidth={1.75} aria-hidden /> {pending ? "Salvando…" : "Salvar perfil"}
            </button>
          </>
        }
      />
      {profile && <input type="hidden" name="id" value={profile.id} />}
      {state?.error && <div className="alert error">{state.error}</div>}

      <section className="card stack">
        <h2 className="card-title">Identificação</h2>
        <div className="cfg-two">
          <label className="cfg-field">
            Nome do perfil
            <input name="name" defaultValue={profile?.name ?? ""} required maxLength={80} placeholder="Expedição" />
          </label>
          <label className="cfg-field">
            Descrição
            <input name="description" defaultValue={profile?.description ?? ""} maxLength={500} placeholder="Opcional" />
          </label>
        </div>
      </section>

      {/* apps gerenciados: os do repositório escolhidos no modo (app único ou grade); o editor grava em managedApp */}
      <input type="hidden" name="managedAppsPresent" value="1" />
      <ConfigEditor
        key={profile?.updatedAt ?? "novo"}
        name="config"
        initial={profile?.config ?? NEW_PROFILE_CONFIG}
        catalog={catalog}
        hasExistingPin={profile?.config?.security?.pinHash === "<definido>"}
        repo={repo.map((a) => ({ packageName: a.packageName, label: a.label, version: a.versions[0]?.versionName ?? null }))}
        managedField="managedApp"
      />

    </form>
  );
}
