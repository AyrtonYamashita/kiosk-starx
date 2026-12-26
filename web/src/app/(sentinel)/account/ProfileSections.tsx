"use client";

import { useTheme } from "next-themes";
import { useState } from "react";
import { Avatar, Badge, Button, Field, Icon, Input, Segmented } from "@/ds";
import { changePassword, logout, updateMyName } from "@/lib/actions";
import type { Me, MfaInfo } from "@/lib/api";
import { useHydrated } from "@/lib/client";
import { Row, SectionHead } from "./Row";
import { useToastAction } from "./useToastAction";
import s from "./account.module.css";

const roleName = (me: Me) => (me.platform ? "Plataforma" : me.role === "admin" ? "Administrador" : "Operador");

/** Perfil: quem é, nome de exibição (editável), e-mail e cargo (só um administrador muda), duas etapas e saída. */
export function Profile({ me, mfa, privacy, title, onManage }: { me: Me; mfa: MfaInfo; privacy: boolean; title: string; onManage: () => void }) {
  const [name, setName] = useState(me.displayName ?? "");
  const [, save, pending] = useToastAction(updateMyName, { title: "Perfil salvo", message: "Suas informações foram atualizadas." });
  const shown = name.trim() || me.username;
  const mfaOn = mfa.passkeys.length > 0 || mfa.totp.enabled;
  const dirty = name.trim() !== (me.displayName ?? "");

  return (
    <>
      <SectionHead title={title} />
      <div className={s.who}>
        <Avatar name={shown} className={s.avatar} />
        <div className={s.whoText}>
          <span className={s.whoName}>{shown}</span>
          <span className={s.whoBadges}>
            <Badge tone="primary" icon={false}>
              {roleName(me)}
            </Badge>
            {mfaOn ? (
              <Badge tone="success" icon="seguranca">
                2FA ativo
              </Badge>
            ) : (
              <Badge tone="neutral" icon="email">
                2FA por e-mail
              </Badge>
            )}
          </span>
        </div>
      </div>

      <form action={save} className={s.rows}>
        <Row label="Nome" hint="Como você aparece para os outros usuários">
          <Field label="Nome" hideLabel>
            <Input name="displayName" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={me.username} autoComplete="name" />
          </Field>
        </Row>
        <Row label="E-mail" hint="Usado para entrar e receber o código de acesso. Só um administrador altera, em Usuários.">
          <Field label="E-mail" hideLabel>
            <Input icon="email" value={me.email ?? ""} placeholder="Sem e-mail cadastrado" readOnly aria-readonly />
          </Field>
        </Row>
        <Row label="Cargo" hint="Somente administradores alteram o cargo">
          <Field label="Cargo" hideLabel>
            <Input icon="cadeado" value={roleName(me)} disabled readOnly />
          </Field>
        </Row>
        <Row label="Verificação em duas etapas" hint={mfaOn ? "Passkey ou app autenticador no segundo passo" : "Sem passkey nem app, o código vai por e-mail"}>
          <span className={s.inline}>
            <Badge tone={mfaOn ? "success" : "neutral"} icon={false}>
              {mfaOn ? "Ativa" : "Por e-mail"}
            </Badge>
            <button type="button" className={s.textLink} onClick={onManage}>
              Gerenciar
            </button>
          </span>
        </Row>
        <div className={s.formFoot}>
          <Button type="submit" icon="check" loading={pending} disabled={!dirty}>
            Salvar alterações
          </Button>
        </div>
      </form>

      <div className={s.footLinks}>
        <form action={logout}>
          <Button type="submit" variant="secondary" icon="sair">
            Sair desta sessão
          </Button>
        </form>
        <a href="/account/export" download className={s.footLink}>
          <Icon name="baixar" size={16} />
          Baixar meus dados
        </a>
        {privacy && (
          <a href="/privacidade" target="_blank" rel="noreferrer" className={s.footLink}>
            <Icon name="seguranca" size={16} />
            Política de privacidade
          </a>
        )}
      </div>
    </>
  );
}

/** Senha: atual, nova (mínimo de 10) e confirmação. Trocar encerra as outras sessões e os navegadores confiáveis. */
export function Password() {
  const [round, setRound] = useState(0);
  const [, change, pending] = useToastAction(
    async (prev, form) => {
      const r = await changePassword(prev, form);
      if (r?.ok) setRound((n) => n + 1);
      return r;
    },
    { title: "Senha alterada", message: "Use a nova senha no próximo acesso. As outras sessões foram encerradas." },
    "Não foi possível alterar",
  );
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const short = next.length > 0 && next.length < 10;
  const mismatch = confirm.length > 0 && confirm !== next;

  return (
    <>
      <SectionHead title="Senha" hint="Trocar a senha encerra as outras sessões e remove os navegadores confiáveis." />
      <form action={change} className={s.rows} key={round}>
        <Row label="Senha atual">
          <Field label="Senha atual" hideLabel>
            <Input name="current" type="password" autoComplete="current-password" required />
          </Field>
        </Row>
        <Row label="Nova senha" hint="Mínimo de 10 caracteres">
          <Field label="Nova senha" hideLabel error={short ? "Use pelo menos 10 caracteres" : undefined}>
            <Input name="next" type="password" autoComplete="new-password" minLength={10} required value={next} onChange={(e) => setNext(e.target.value)} />
          </Field>
        </Row>
        <Row label="Confirmar nova senha">
          <Field label="Confirmar nova senha" hideLabel error={mismatch ? "As senhas não conferem" : undefined}>
            <Input name="confirm" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
        </Row>
        <div className={s.formFoot}>
          <Button type="submit" icon="cadeado" loading={pending} disabled={short || mismatch || !next || !confirm}>
            Alterar senha
          </Button>
        </div>
      </form>
    </>
  );
}

/** Aparência: claro, escuro ou seguir o sistema. Vale para este navegador. */
export function Appearance() {
  const { theme, setTheme } = useTheme();
  const ready = useHydrated();
  return (
    <>
      <SectionHead title="Aparência" />
      <div className={s.rows}>
        <Row label="Tema" hint="Sistema segue o tema do seu aparelho. Vale para este navegador.">
          <Segmented
            label="Tema"
            value={ready ? (theme ?? "system") : "system"}
            onChange={setTheme}
            options={[
              { value: "light", label: "Claro", icon: "aparencia" },
              { value: "dark", label: "Escuro", icon: "aparencia" },
              { value: "system", label: "Sistema", icon: "dispositivos" },
            ]}
          />
        </Row>
      </div>
    </>
  );
}
