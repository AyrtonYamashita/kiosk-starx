import { Lock, ShieldCheck, Smartphone } from "lucide-react";
import { LogoutButton } from "@/components/LogoutButton";
import { api, type Me, type MfaInfo, type PushInfo, type SessionInfo } from "@/lib/api";
import { SessionsTable } from "@/components/SessionsTable";
import { ThemePicker } from "@/components/brand/ThemePicker";
import { PageHeader } from "@/components/PageHeader";
import { MobileSectionTabs } from "@/components/MobileSectionTabs";
import { ChevronLeft } from "lucide-react";
import { NameForm } from "./NameForm";
import { PasswordForm } from "./PasswordForm";
import { PasskeysSection } from "./PasskeysSection";
import { TotpSection } from "./TotpSection";
import { PushCard } from "./PushCard";
import { RecoveryCodes, TrustedDevices } from "./MfaCard";
import Link from "@/components/Link";
import { privacyConfig } from "@/lib/privacy";

export const dynamic = "force-dynamic";

/*
  Conta (canvas "Conta"): à esquerda Perfil, Senha e Notificações; à direita Aparência, Verificação em duas etapas,
  Navegadores confiáveis e Minhas sessões ativas. No celular, uma coluna só.
*/
export default async function AccountPage() {
  const [me, { sessions, idleHours }, mfa, push] = await Promise.all([
    api<Me>("/v1/admin/me"),
    api<{ sessions: SessionInfo[]; idleHours: number }>("/v1/admin/sessions"),
    api<MfaInfo>("/v1/admin/mfa"),
    // API antiga (sem notificações): a página abre sem o card
    api<PushInfo>("/v1/admin/push").catch(() => null),
  ]);
  const others = sessions.filter((s) => !s.current).length;
  const mfaOn = mfa.passkeys.length > 0 || mfa.totp.enabled;
  const mfaBadge = mfaOn ? (
    <span className="badge ok">
      <ShieldCheck size={14} strokeWidth={2} aria-hidden /> 2FA ativo
    </span>
  ) : (
    <span className="badge off">
      <ShieldCheck size={14} strokeWidth={2} aria-hidden /> 2FA por e-mail
    </span>
  );

  return (
    <div className="stack wide">
      <PageHeader
        title="Conta"
        mobileTitle={
          <span className="mobile-back-title">
            <Link href="/conta" aria-label="Voltar para Conta" className="mobile-back">
              <ChevronLeft size={22} strokeWidth={2} aria-hidden />
            </Link>
            Minha conta
          </span>
        }
        aside={<span>Seus dados, segurança e preferências</span>}
      />
      <MobileSectionTabs
        className="account-layout"
        tabs={[
          { id: "perfil", label: "Perfil" },
          { id: "seguranca", label: "Segurança" },
          { id: "acessos", label: "Acessos" },
        ]}
      >
        <div className="account-col">
          <section className="card stack account-card" data-tab="perfil">
            <h2 className="card-title">Perfil</h2>
            <div className="account-who">
              <span className="avatar account-avatar" aria-hidden>
                {(me.displayName ?? me.username).slice(0, 2).toUpperCase()}
              </span>
              <div className="account-id">
                <strong className="account-name">{me.displayName ?? me.username}</strong>
                <span className="account-role">
                  <span className="muted">{me.platform ? "Plataforma" : me.role === "admin" ? "Administrador" : "Operador"}</span>
                  {mfaBadge}
                </span>
              </div>
            </div>
            <NameForm current={me.displayName} placeholder={me.username} />
            <label className="cfg-field">
              E-mail
              <input value={me.email ?? ""} placeholder="sem e-mail cadastrado" readOnly aria-readonly title="O e-mail é alterado por um administrador em Usuários" />
            </label>
            <div className="account-links">
              <LogoutButton />
              <a href="/account/export" className="link-button small" download>
                Baixar meus dados
              </a>
              {privacyConfig() && (
                <Link href="/privacidade" className="link-button small" target="_blank">
                  Política de privacidade
                </Link>
              )}
            </div>
          </section>

          <section className="card stack account-card" data-tab="perfil">
            <h2 className="card-title">Senha</h2>
            <PasswordForm />
          </section>

          {push && (
            <div data-tab="perfil">
              <PushCard info={push} />
            </div>
          )}
        </div>

        <div className="account-col">
          <section className="card stack account-card" data-tab="perfil">
            <h2 className="card-title">Aparência</h2>
            <ThemePicker />
            <span className="muted small">Sistema segue o tema do seu aparelho. Vale para este navegador.</span>
          </section>

          <section className="card stack account-card" data-tab="seguranca">
            <div className="section-head">
              <div className="section-head-col">
                <h2 className="card-title">Verificação em duas etapas</h2>
                <span className="muted small">Passkeys, app autenticador e códigos de recuperação.</span>
              </div>
              {mfaBadge}
            </div>
            <p className="muted small" style={{ margin: 0, overflowWrap: "anywhere" }}>
              Sem passkey nem app, o código de entrada vai por e-mail para <span className="mono">{mfa.email ?? "— (sem e-mail: peça ao administrador)"}</span>.
            </p>
            <div className="mfa-sec">
              <span className="section-label">Passkeys · {mfa.passkeys.length}</span>
              <PasskeysSection passkeys={mfa.passkeys} />
            </div>
            <div className="mfa-row">
              <span className="quick-ico" aria-hidden>
                <Smartphone size={18} strokeWidth={1.75} />
              </span>
              <div className="mfa-row-body">
                <strong>App autenticador</strong>
                <TotpSection enabled={mfa.totp.enabled} since={mfa.totp.since} />
              </div>
            </div>
            <div className="mfa-row">
              <span className="quick-ico" aria-hidden>
                <Lock size={18} strokeWidth={1.75} />
              </span>
              <div className="mfa-row-body">
                <strong>Códigos de recuperação</strong>
                <RecoveryCodes left={mfa.recoveryCodesLeft} />
              </div>
            </div>
          </section>

          <section className="stack" style={{ gap: 10 }} data-tab="acessos">
            <div className="section-head-col">
              <h2 className="section-title">Navegadores confiáveis</h2>
              <span className="muted small">Não pedem a verificação em duas etapas de novo ({mfa.trustedDevices.length}).</span>
            </div>
            <div className="card account-card">
              <TrustedDevices info={mfa} />
            </div>
          </section>

          <section className="stack" style={{ gap: 10 }} data-tab="acessos">
            <div className="section-head-col">
              <h2 className="section-title">Minhas sessões ativas</h2>
              <span className="muted small">
                Onde sua conta está conectada agora. {others > 0 ? `${others} em outros navegadores. ` : ""}Cada sessão vale até 2 dias e expira após {idleHours} h sem uso.
              </span>
            </div>
            <div className="card list-card">
              <SessionsTable sessions={sessions} />
            </div>
          </section>
        </div>
      </MobileSectionTabs>
    </div>
  );
}
