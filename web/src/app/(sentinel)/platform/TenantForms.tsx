"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Button, Checkbox, ConfirmDialog, Drawer, Field, Input, useToast } from "@/ds";
import { createTenant, updateTenant } from "@/lib/actions";
import type { PlatformTenant } from "@/lib/api";
import { MODULE_LABEL, type TenantModule } from "@/lib/plan";
import s from "./platform.module.css";

/** Plano: limite de coletores (vazio = sem limite) e módulos além do kiosk/MDM. */
function PlanFields({ deviceLimit = null, modules = [] }: { deviceLimit?: number | null; modules?: TenantModule[] }) {
  return (
    <>
      <input type="hidden" name="plan" value="1" />
      <Field label="Limite de coletores" hint="Vazio = sem limite">
        <Input name="deviceLimit" type="number" min={0} step={1} inputMode="numeric" defaultValue={deviceLimit ?? ""} placeholder="Sem limite" />
      </Field>
      <fieldset className={s.modules}>
        <legend className={s.legend}>Módulos</legend>
        <p className={s.hint}>O kiosk e o MDM já vêm incluídos.</p>
        {(Object.keys(MODULE_LABEL) as TenantModule[]).map((m) => (
          <Checkbox key={m} name="modules" value={m} defaultChecked={modules.includes(m)} label={MODULE_LABEL[m]} />
        ))}
      </fieldset>
    </>
  );
}

/** Empresa nova com o plano e o primeiro administrador (ele troca a senha em Minha conta). */
export function CreateTenantForm() {
  const [state, action, pending] = useActionState(createTenant, undefined);
  return (
    <form action={action} className={s.form}>
      <section className={s.formSection}>
        <h2 className={s.formTitle}>Empresa</h2>
        <div className={s.formGrid}>
          <Field label="Nome da empresa" required>
            <Input name="name" required minLength={2} maxLength={80} placeholder="Transportadora Exemplo" />
          </Field>
          <Field label="Apelido" hint="Minúsculas, números e hífen" required>
            <Input name="slug" required pattern="[a-z0-9][a-z0-9-]{1,39}" maxLength={40} placeholder="exemplo" autoCapitalize="none" spellCheck={false} mono />
          </Field>
        </div>
      </section>
      <section className={s.formSection}>
        <h2 className={s.formTitle}>Plano</h2>
        <div className={s.formGrid}>
          <PlanFields />
        </div>
      </section>
      <section className={s.formSection}>
        <h2 className={s.formTitle}>Primeiro administrador</h2>
        <div className={s.formGrid}>
          <Field label="Nome">
            <Input name="displayName" maxLength={80} placeholder="Maria Silva" />
          </Field>
          <Field label="Usuário (login)" required>
            <Input name="username" required minLength={3} maxLength={64} placeholder="maria.silva" autoCapitalize="none" autoCorrect="off" spellCheck={false} mono />
          </Field>
          <Field label="E-mail" required>
            <Input name="email" type="email" icon="email" required maxLength={200} placeholder="maria@exemplo.com.br" />
          </Field>
          <span />
          <Field label="Senha inicial" hint="Mínimo de 10 caracteres" required>
            <Input name="password" type="password" required minLength={10} autoComplete="new-password" />
          </Field>
          <Field label="Repita a senha" required>
            <Input name="confirm" type="password" required minLength={10} autoComplete="new-password" />
          </Field>
        </div>
      </section>
      {state?.error && (
        <p role="alert" className={s.formError}>
          {state.error}
        </p>
      )}
      <div className={s.formActions}>
        <Button type="submit" loading={pending}>
          Criar empresa
        </Button>
      </div>
    </form>
  );
}

/** Editar (painel lateral): nome e plano; suspender ou reativar, com confirmação para suspender. */
export function EditTenantDrawer({ tenant: t, open, onOpenChange }: { tenant: PlatformTenant | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [state, action, pending] = useActionState(updateTenant, undefined);
  const [busy, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const shown = useRef(state);

  // resultado do salvar: aviso e fecha
  useEffect(() => {
    if (state === shown.current) return;
    shown.current = state;
    if (state?.ok) {
      toast.show({ tone: "success", title: state.ok });
      onOpenChange(false);
    }
  }, [state, toast, onOpenChange]);

  const setStatus = (status: "active" | "suspended") =>
    start(async () => {
      if (!t) return;
      const f = new FormData();
      f.set("id", t.id);
      f.set("status", status);
      const r = await updateTenant(undefined, f);
      if (r?.error) toast.show({ tone: "danger", title: "Não foi possível alterar", message: r.error });
      else {
        toast.show({ tone: "success", title: r?.ok ?? "Salvo." });
        setConfirm(false);
        onOpenChange(false);
      }
    });

  const suspended = t?.status === "suspended";
  return (
    <>
      <Drawer
        open={open && !!t}
        onOpenChange={onOpenChange}
        title={t ? `Editar ${t.name}` : "Editar empresa"}
        description={t ? `Apelido ${t.slug}` : undefined}
        width={440}
        modalLock
        footer={
          <div className={s.drawerFoot}>
            {suspended ? (
              <Button variant="secondary" onClick={() => setStatus("active")} loading={busy}>
                Reativar empresa
              </Button>
            ) : (
              <Button variant="danger" onClick={() => setConfirm(true)}>
                Suspender
              </Button>
            )}
            <span className={s.spacer} />
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button onClick={() => formRef.current?.requestSubmit()} loading={pending}>
              Salvar
            </Button>
          </div>
        }
      >
        {t && (
          <form key={t.id} ref={formRef} action={action} className={s.drawerForm}>
            <input type="hidden" name="id" value={t.id} />
            <Field label="Nome">
              <Input name="name" defaultValue={t.name} minLength={2} maxLength={80} />
            </Field>
            <PlanFields deviceLimit={t.deviceLimit} modules={t.modules} />
            {state?.error && (
              <p role="alert" className={s.formError}>
                {state.error}
              </p>
            )}
          </form>
        )}
      </Drawer>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Suspender ${t?.name ?? "empresa"}?`}
        description="Os usuários da empresa saem na hora e não entram até reativar. Os coletores continuam funcionando."
        confirmLabel="Suspender"
        onConfirm={() => setStatus("suspended")}
      />
    </>
  );
}
