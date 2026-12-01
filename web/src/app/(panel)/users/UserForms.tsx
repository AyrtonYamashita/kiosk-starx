"use client";

import { useActionToast } from "@/components/Toasts";
import { useActionState, useState } from "react";
import { createUser, resetUserMfa, updateUser } from "@/lib/actions";
import type { UserInfo } from "@/lib/api";
import { useConfirm } from "@/components/ConfirmDialog";
import { Drawer } from "@/components/Drawer";
import { LockOpen, PencilLine, Plus } from "lucide-react";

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
    <form action={action} className="stack">
      <div className="grid">
        <label>
          Nome
          <input name="displayName" maxLength={80} placeholder="João Silva" />
        </label>
        <label>
          Usuário (login)
          <input name="username" required minLength={3} maxLength={64} placeholder="joao.silva" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        </label>
        <label>
          E-mail
          <input name="email" type="email" required maxLength={200} placeholder="joao@pstarx.com" />
        </label>
        <label>
          Papel
          <select name="role" defaultValue="operator">
            <option value="operator">Operador</option>
            <option value="admin">Administrador</option>
          </select>
        </label>
      </div>
      <div className="grid">
        <label>
          Senha inicial (mínimo 10 caracteres)
          <input name="password" type="password" required minLength={10} autoComplete="new-password" />
        </label>
        <label>
          Repita a senha
          <input name="confirm" type="password" required minLength={10} autoComplete="new-password" />
        </label>
      </div>
      <Feedback state={state} />
      <div>
        <button className="primary" disabled={pending}>
          {pending ? "Criando…" : "Criar usuário"}
        </button>
      </div>
    </form>
  );
}

/** Editar e-mail e papel, redefinir senha e ativar/desativar (desativar e trocar papel/senha encerram as sessões). */
export function EditUser({ user, self }: { user: UserInfo; self: boolean }) {
  const ask = useConfirm();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(updateUser, undefined);
  const [mfaState, resetMfa, resetting] = useActionState(resetUserMfa, undefined);
  return (
    <>
    <button type="button" className="icon-btn" aria-label={`Editar ${user.displayName ?? user.username}`} title="Editar" onClick={() => setOpen(true)}>
      <PencilLine size={18} strokeWidth={1.75} aria-hidden />
    </button>
    <Drawer open={open} onClose={() => setOpen(false)} title={`Editar ${user.displayName ?? user.username}`}>
    <form action={action} className="stack" style={{ textAlign: "left" }}>
      <input type="hidden" name="id" value={user.id} />
      <label>
        Nome
        <input name="displayName" defaultValue={user.displayName ?? ""} maxLength={80} placeholder={user.username} />
      </label>
      <label>
        E-mail
        <input name="email" type="email" defaultValue={user.email ?? ""} maxLength={200} />
      </label>
      {!self && (
        <label>
          Papel
          <select name="role" defaultValue={user.role}>
            <option value="operator">Operador</option>
            <option value="admin">Administrador</option>
          </select>
        </label>
      )}
      <label>
        Nova senha (opcional)
        <input name="password" type="password" minLength={10} autoComplete="new-password" placeholder="deixe vazio para manter" />
      </label>
      {!self && (
        <label>
          Situação
          <select name="disabled" defaultValue={user.disabled ? "1" : "0"}>
            <option value="0">Ativo</option>
            <option value="1">Desativado (não entra; sessões encerradas)</option>
          </select>
        </label>
      )}
      <Feedback state={state} />
      <div className="row">
        <button className="primary" disabled={pending}>
          {pending ? "Salvando…" : "Salvar"}
        </button>
        <button type="button" onClick={() => setOpen(false)}>
          Cancelar
        </button>
      </div>
      <div className="row" style={{ borderTop: "1px solid var(--rule)", paddingTop: 10 }}>
        <button
          type="submit"
          formAction={resetMfa}
          className="danger"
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
          Zerar 2FA (perdeu o acesso)
        </button>
      </div>
      <Feedback state={mfaState} />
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
