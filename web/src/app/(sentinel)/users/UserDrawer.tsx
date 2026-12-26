"use client";

import { useState } from "react";
import { Avatar, Button, ConfirmDialog, Drawer, Field, Input, Select, Switch } from "@/ds";
import { createUser, resetUserMfa, updateUser } from "@/lib/actions";
import type { UserInfo } from "@/lib/api";
import { relDay } from "@/lib/format";
import { useRun } from "../devices/[id]/DeviceForms";
import { useToastAction } from "../account/useToastAction";
import s from "./users.module.css";

/** Gaveta "Editar usuário": nome, e-mail, cargo, nova senha, zerar 2FA e situação (cargo e situação, só de outros). */
export function UserDrawer({ user, self, open, onOpenChange }: { user: UserInfo | null; self: boolean; open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title="Editar usuário"
      description={user ? `${user.displayName ?? user.username} · @${user.username} · último login: ${user.lastLoginAt ? relDay(user.lastLoginAt) : "nunca"}` : undefined}
      width={480}
      modalLock
      footer={
        <div className={s.drawerFoot}>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="user-edit" icon="check">
            Salvar
          </Button>
        </div>
      }
    >
      {user && <EditForm key={user.id} user={user} self={self} onDone={() => onOpenChange(false)} />}
    </Drawer>
  );
}

function EditForm({ user, self, onDone }: { user: UserInfo; self: boolean; onDone: () => void }) {
  const { run } = useRun();
  const [active, setActive] = useState(!user.disabled);
  const [password, setPassword] = useState("");
  const short = password.length > 0 && password.length < 10;
  const [, save] = useToastAction(
    async (prev, form) => {
      const r = await updateUser(prev, form);
      if (r?.ok) onDone();
      return r;
    },
    { title: "Usuário salvo", message: "As alterações já valem no próximo acesso." },
  );

  return (
    <form id="user-edit" action={save} className={s.drawerForm} onSubmit={(e) => short && e.preventDefault()}>
      <input type="hidden" name="id" value={user.id} />
      <div className={s.drawerWho}>
        <Avatar name={user.displayName ?? user.username} />
        <span className={s.whoText}>
          <span className={s.whoName}>{user.displayName ?? user.username}</span>
          <span className={s.whoSub}>
            @{user.username} · Último login: {user.lastLoginAt ? relDay(user.lastLoginAt) : "nunca"}
          </span>
        </span>
      </div>
      <Field label="Nome">
        <Input name="displayName" defaultValue={user.displayName ?? ""} maxLength={80} placeholder={user.username} />
      </Field>
      <Field label="E-mail" hint="Recebe o código de acesso">
        <Input name="email" type="email" icon="email" defaultValue={user.email ?? ""} maxLength={200} />
      </Field>
      {!self && (
        <Field label="Cargo" hint="Trocar o cargo encerra as sessões da pessoa">
          <Select name="role" defaultValue={user.role}>
            <option value="operator">Operador</option>
            <option value="admin">Administrador</option>
          </Select>
        </Field>
      )}
      <Field label="Nova senha" hint="Mínimo de 10 caracteres. Deixe em branco para manter." error={short ? "Use pelo menos 10 caracteres" : undefined}>
        <Input name="password" type="password" autoComplete="new-password" placeholder="Deixe em branco para manter" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>

      <div className={s.drawerRow}>
        <span className={s.drawerRowText}>
          <span className={s.itemTitle}>Verificação em duas etapas</span>
          <span className={s.itemSub}>Perdeu o acesso? Zerar remove o app autenticador, as passkeys, os códigos e os navegadores confiáveis.</span>
        </span>
        <ConfirmDialog
          title={`Zerar o 2FA de ${user.username}?`}
          description={`Remove o app autenticador, as passkeys, os códigos de recuperação e os navegadores confiáveis${self ? "" : ", e encerra as sessões"}. A pessoa configura de novo no próximo login.`}
          confirmLabel="Zerar 2FA"
          onConfirm={() => run(resetUserMfa, { id: user.id }, { title: "2FA zerado", message: "O usuário vai configurar a verificação no próximo login." })}
          trigger={
            <Button size="sm" variant="secondary" icon="chave">
              Zerar 2FA
            </Button>
          }
        />
      </div>

      {!self && (
        <div className={s.drawerSwitch}>
          <input type="hidden" name="disabled" value={active ? "0" : "1"} />
          <Switch
            end
            label="Usuário ativo"
            hint="Desativado não entra e tem as sessões encerradas. Somente administradores alteram a situação."
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
          />
        </div>
      )}
    </form>
  );
}

/** Gaveta "Novo usuário": nome, usuário, e-mail, cargo e senha inicial. */
export function NewUserDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title="Novo usuário"
      description="No primeiro acesso a pessoa configura a verificação em duas etapas."
      width={480}
      modalLock
      footer={
        <div className={s.drawerFoot}>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="user-new" icon="mais">
            Criar usuário
          </Button>
        </div>
      }
    >
      {open && <NewForm onDone={() => onOpenChange(false)} />}
    </Drawer>
  );
}

function NewForm({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const short = password.length > 0 && password.length < 10;
  const mismatch = confirm.length > 0 && confirm !== password;
  const [, create] = useToastAction(
    async (prev, form) => {
      const r = await createUser(prev, form);
      if (r?.ok) onDone();
      return r;
    },
    { title: "Usuário criado", message: "Passe a senha inicial por um canal seguro." },
    "Não foi possível criar",
  );
  return (
    <form id="user-new" action={create} className={s.drawerForm} onSubmit={(e) => (short || mismatch) && e.preventDefault()}>
      <Field label="Nome">
        <Input name="displayName" maxLength={80} placeholder="João Silva" autoComplete="off" />
      </Field>
      <Field label="Usuário" hint="Usado para entrar, junto com o e-mail" required>
        <Input name="username" required minLength={3} maxLength={64} placeholder="joao.silva" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" />
      </Field>
      <Field label="E-mail" hint="Recebe o código de acesso" required>
        <Input name="email" type="email" icon="email" required maxLength={200} placeholder="joao@empresa.com.br" autoComplete="off" />
      </Field>
      <Field label="Cargo">
        <Select name="role" defaultValue="operator">
          <option value="operator">Operador</option>
          <option value="admin">Administrador</option>
        </Select>
      </Field>
      <Field label="Senha inicial" hint="Mínimo de 10 caracteres" error={short ? "Use pelo menos 10 caracteres" : undefined} required>
        <Input name="password" type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <Field label="Repetir senha" error={mismatch ? "As senhas não conferem" : undefined} required>
        <Input name="confirm" type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </Field>
    </form>
  );
}
