"use client";

import { useActionState, useState } from "react";
import { Button, Field, Icon, Input } from "@/ds";
import { login } from "@/lib/actions";
import { Blocked } from "./Blocked";
import { PasskeyLogin } from "./PasskeyLogin";
import s from "./login.module.css";

/** Senha (com mostrar/ocultar), "Esqueci a senha", erro e, quando a conta ou o IP é bloqueado, a tela de bloqueio. */
export function LoginForm({ notice }: { notice: string | null }) {
  const [state, action, pending] = useActionState(login, undefined);
  const [show, setShow] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [back, setBack] = useState<number | null>(null);

  // bloqueado (429): troca o formulário pela tela de bloqueio até voltar
  if (state?.retryAfterSec && state.at && back !== state.at) {
    return <Blocked retryAfterSec={state.retryAfterSec} at={state.at} onBack={() => setBack(state.at!)} />;
  }
  const error = state?.error && !state.retryAfterSec ? state.error : null;

  return (
    <div className={s.stack}>
      {notice && !state && (
        <p className={`${s.alert} ${s.alertWarn}`} role="status">
          <Icon name="alerta" size={18} />
          {notice}
        </p>
      )}
      <form action={action} className={s.form}>
        <Field label="E-mail ou usuário">
          <Input
            appearance="underline"
            icon="email"
            name="username"
            defaultValue={state?.username}
            placeholder="voce@empresa.com.br"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            autoFocus
          />
        </Field>
        <Field label="Senha">
          <Input
            appearance="underline"
            icon="cadeado"
            name="password"
            type={show ? "text" : "password"}
            placeholder="Sua senha"
            autoComplete="current-password"
            required
            end={
              <button type="button" className={s.eye} onClick={() => setShow((v) => !v)} aria-label={show ? "Ocultar senha" : "Mostrar senha"} aria-pressed={show}>
                <Icon name="visualizar" size={18} />
              </button>
            }
          />
        </Field>
        <div className={s.forgotRow}>
          <button type="button" className={s.link} onClick={() => setForgot((v) => !v)} aria-expanded={forgot} aria-controls="esqueci">
            Esqueci a senha
          </button>
        </div>
        {forgot && (
          <p id="esqueci" className={`${s.alert} ${s.alertInfo}`}>
            <Icon name="info" size={18} />
            Peça ao administrador da sua empresa para definir uma senha nova em Usuários. Você troca por uma sua em Minha conta.
          </p>
        )}
        {error && (
          <p className={`${s.alert} ${s.alertDanger}`} role="alert">
            <Icon name="erro" size={18} />
            {/usuário ou senha incorretos/i.test(error) ? "Não foi possível entrar. Confira e-mail e senha." : error}
          </p>
        )}
        <Button type="submit" size="lg" block loading={pending}>
          Entrar
        </Button>
      </form>
      <PasskeyLogin />
    </div>
  );
}
