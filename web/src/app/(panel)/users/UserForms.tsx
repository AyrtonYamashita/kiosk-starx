"use client";

import { useActionToast } from "@/components/Toasts";
import { useActionState, useState } from "react";
import { createUser, resetUserMfa, updateUser } from "@/lib/actions";
import type { UserInfo } from "@/lib/api";
import { useConfirm } from "@/components/ConfirmDialog";
import { Drawer } from "@/components/Drawer";
import { LockOpen, PencilLine, Plus, Save } from "lucide-react";

function Feedback({ state }: { state: { ok?: string; error?: string } | undefined }) {
  useActionToast(state);
  if (state?.error) return <div className="alert error">{state.error}</div>;
  return null;
}

/** "Novo usuário" no cabeçalho: abre o painel lateral com o formulário. */
export function NewUserButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="primary" onClick={() => setOpen(true)}>
        <Plus size={18} strokeWidth={2} aria-hidden /> Novo usuário
      </button>
      <Drawer open={open} onClose={() => setOpen(false)} title="Novo usuário">
        <CreateUserForm />
      </Drawer>
    </>
  );
}

export function CreateUserForm() {
  const [state, action, pending] = useActionState(createUser, undefined);
  return (
    <form action={action} className="drawer-form">
        <label className="cfg-field">
          Nome
          <input name="displayName" maxLength={80} placeholder="João Silva" />
        </label>
        <label className="cfg-field">
          Usuário
          <input name="username" required minLength={3} maxLength={64} placeholder="joao.silva" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        </label>
        <label className="cfg-field">
          E-mail
          <input name="email" type="email" required maxLength={200} placeholder="joao@pstarx.com" />
        </label>
        <label className="cfg-field">
          Papel
          <select name="role" defaultValue="operator">
            <option value="operator">Operador</option>
            <option value="admin">Administrador</option>
          </select>
        </label>
        <label className="cfg-field">
          Senha inicial
          <input name="password" type="password" required minLength={10} autoComplete="new-password" />
        </label>
        <label className="cfg-field">
          Repetir senha
          <input name="confirm" type="password" required minLength={10} autoComplete="new-password" />
        </label>
      <Feedback state={state} />
      <span className="muted small">A senha precisa ter no mínimo 10 caracteres. No primeiro acesso a pessoa configura a verificação em duas etapas.</span>
      <div className="drawer-actions">
        <button className="primary" disabled={pending}>
          <Plus size={18} strokeWidth={2} aria-hidden /> {pending ? "Criando…" : "Criar usuário"}
        </button>
      </div>
    </form>
  );
}

/** Editar e-mail e papel, redefinir senha e ativar/desativar (desativar e trocar papel/senha encerram as sessões). */
export function EditUser({ user, self }: { user: UserInfo; self: boolean }) {
  const ask = useConfirm();
  const [open, setOpen] = useState(false);
  const [disabled, setDisabled] = useState(user.disabled);
  const [state, action, pending] = useActionState(updateUser, undefined);
  const [mfaState, resetMfa, resetting] = useActionState(resetUserMfa, undefined);
  return (
    <>
    <button type="button" className="icon-btn" aria-label={`Editar ${user.displayName ?? user.username}`} title="Editar" onClick={() => setOpen(true)}>
      <PencilLine size={18} strokeWidth={1.75} aria-hidden />
    </button>
    <Drawer open={open} onClose={() => setOpen(false)} title="Editar usuário" subtitle={`${user.displayName ?? user.username} · @${user.username}`}>
    <form action={action} className="drawer-form">
      <input type="hidden" name="id" value={user.id} />
      <label className="cfg-field">
        Nome
        <input name="displayName" defaultValue={user.displayName ?? ""} maxLength={80} placeholder={user.username} />
      </label>
      <label className="cfg-field">
        E-mail
        <input name="email" type="email" defaultValue={user.email ?? ""} maxLength={200} />
      </label>
      {!self && (
        <label className="cfg-field">
          Cargo
          <select name="role" defaultValue={user.role}>
            <option value="operator">Operador</option>
            <option value="admin">Administrador</option>
          </select>
        </label>
      )}
      <label className="cfg-field">
        Nova senha
        <input name="password" type="password" minLength={10} autoComplete="new-password" placeholder="Deixe em branco para manter a atual" />
        <span className="muted small cfg-hint">Mínimo de 10 caracteres.</span>
      </label>
      <div className="mfa-box">
        <span className="switch-text">
          <span>Verificação em duas etapas</span>
          <span className="muted small">Perdeu o acesso? Zerar apaga os códigos e os navegadores confiáveis.</span>
        </span>
        <button
          type="submit"
          formAction={resetMfa}
          className="danger-outline"
          disabled={resetting}
          onClick={(e) =>
            ask.click(e, {
              title: `Zerar o 2FA de ${user.username}?`,
              message: `Apaga os códigos de recuperação e os navegadores confiáveis${self ? "" : " e encerra as sessões"}.`,
              confirmLabel: "Zerar 2FA",
              danger: true,
            })
          }
        >
          Zerar 2FA
        </button>
      </div>
      <Feedback state={mfaState} />
      {!self && (
        <div className="cfg-field">
          <span>Situação</span>
          <div className="corner-buttons" role="radiogroup" aria-label="Situação">
            <label className={`seg-radio${!disabled ? " on" : ""}`}>
              <input type="radio" name="disabled" value="0" checked={!disabled} onChange={() => setDisabled(false)} className="sr-only" /> Ativo
            </label>
            <label className={`seg-radio${disabled ? " on" : ""}`}>
              <input type="radio" name="disabled" value="1" checked={disabled} onChange={() => setDisabled(true)} className="sr-only" /> Desativado
            </label>
          </div>
          <span className="muted small cfg-hint">Desativado não entra e tem as sessões encerradas. Só administradores veem ou alteram a situação.</span>
        </div>
      )}
      <Feedback state={state} />
      <div className="drawer-actions">
        <button type="button" onClick={() => setOpen(false)}>
          Cancelar
        </button>
        <button className="primary" disabled={pending}>
          <Save size={18} strokeWidth={1.75} aria-hidden /> {pending ? "Salvando…" : "Salvar alterações"}
        </button>
      </div>
    </form>
    </Drawer>
    </>
  );
}

/** Desbloquear conta ou IP, com confirmação. */
export function UnlockButton({ kind, keyValue, action }: { kind: string; keyValue: string; action: (f: FormData) => Promise<void> }) {
  const ask = useConfirm();
  return (
    <form
      action={action}
      onSubmit={(e) => ask.submit(e, { title: `Desbloquear ${kind === "ip" ? "o IP" : "a conta"} ${keyValue}?`, message: "As tentativas voltam a valer do zero.", confirmLabel: "Desbloquear" })}
    >
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="key" value={keyValue} />
      <button>
        <LockOpen size={18} strokeWidth={1.75} aria-hidden /> Desbloquear
      </button>
    </form>
  );
}
