"use client";

import { useActionToast } from "@/components/Toasts";
import { useConfirm } from "@/components/ConfirmDialog";
import { useActionState, useState } from "react";
import { createTenant, enterTenant, updateTenant } from "@/lib/actions";
import { ago, dateTime } from "@/lib/format";
import type { PlatformTenant } from "@/lib/api";
import { MODULE_LABEL, type TenantModule } from "@/lib/plan";

/** Campos do plano: limite de coletores (vazio = sem limite) e módulos além do kiosk/MDM. */
function PlanFields({ deviceLimit = null, modules = [] }: { deviceLimit?: number | null; modules?: TenantModule[] }) {
  return (
    <>
      <input type="hidden" name="plan" value="1" />
      <label>
        Limite de coletores (vazio = sem limite)
        <input name="deviceLimit" type="number" min={0} step={1} inputMode="numeric" defaultValue={deviceLimit ?? ""} placeholder="sem limite" />
      </label>
      <fieldset className="dev-group" style={{ gap: 6 }}>
        <span className="section-label">Módulos (o kiosk/MDM já vem incluído)</span>
        {(Object.keys(MODULE_LABEL) as TenantModule[]).map((m) => (
          <label key={m} className="check-label" style={{ minHeight: 36 }}>
            <input type="checkbox" name="modules" value={m} defaultChecked={modules.includes(m)} /> {MODULE_LABEL[m]}
          </label>
        ))}
      </fieldset>
    </>
  );
}

/** Empresa nova com o primeiro administrador (ele troca a senha em Conta). */
export function CreateTenantForm() {
  const [state, action, pending] = useActionState(createTenant, undefined);
  useActionToast(state);
  return (
    <form action={action} className="stack">
      <div className="grid">
        <label>
          Nome da empresa
          <input name="name" required minLength={2} maxLength={80} placeholder="Transportadora Exemplo" />
        </label>
        <label>
          Apelido (minúsculas, números e hífen)
          <input name="slug" required pattern="[a-z0-9][a-z0-9-]{1,39}" maxLength={40} placeholder="exemplo" autoCapitalize="none" spellCheck={false} />
        </label>
      </div>
      <span className="section-label">Plano</span>
      <div className="grid">
        <PlanFields />
      </div>
      <span className="section-label">Primeiro administrador</span>
      <div className="grid">
        <label>
          Nome
          <input name="displayName" maxLength={80} placeholder="Maria Silva" />
        </label>
        <label>
          Usuário (login)
          <input name="username" required minLength={3} maxLength={64} placeholder="maria.silva" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        </label>
        <label>
          E-mail
          <input name="email" type="email" required maxLength={200} placeholder="maria@exemplo.com.br" />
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
      {state?.error && <div className="alert error">{state.error}</div>}
      <div>
        <button className="primary" disabled={pending}>
          {pending ? "Criando…" : "Criar empresa"}
        </button>
      </div>
    </form>
  );
}

/** Situação da empresa (ativa/suspensa). */
function StatusBadge({ status }: { status: PlatformTenant["status"] }) {
  return status === "active" ? (
    <span className="badge ok">
      <span className="dot" /> ativa
    </span>
  ) : (
    <span className="badge danger">
      <span className="dot" /> suspensa
    </span>
  );
}

/** Coletores cadastrados, o limite do plano e quantos estão online. */
function DevicesUsage({ t }: { t: PlatformTenant }) {
  return (
    <>
      <strong>{t.devices}</strong>
      {t.deviceLimit !== null ? (
        <>
          {" "}
          de {t.deviceLimit} {t.devices >= t.deviceLimit && <span className="badge warn">no limite</span>}
        </>
      ) : (
        " (sem limite)"
      )}
      <div className="muted">{t.online} online</div>
    </>
  );
}

const planLabel = (t: PlatformTenant) => ["Kiosk", ...t.modules.map((m) => MODULE_LABEL[m] ?? m)].join(" + ");

/** Entrar (suporte) e abrir/fechar a edição. */
function TenantActions({ t, open, toggle, full = false }: { t: PlatformTenant; open: boolean; toggle: () => void; full?: boolean }) {
  return (
    <div className={full ? "tenant-actions full" : "tenant-actions"}>
      <form action={enterTenant}>
        <input type="hidden" name="id" value={t.id} />
        <button className="primary">Entrar</button>
      </form>
      <button type="button" onClick={toggle} aria-expanded={open}>
        {open ? "Fechar" : "Editar"}
      </button>
    </div>
  );
}

/** Nome, plano e suspensão (suspender derruba as sessões dos usuários da empresa). */
function TenantEditForm({ t }: { t: PlatformTenant }) {
  const ask = useConfirm();
  const [state, action, pending] = useActionState(updateTenant, undefined);
  useActionToast(state);
  const suspending = t.status === "active";
  return (
    <form action={action} className="stack" style={{ maxWidth: 720 }}>
      <input type="hidden" name="id" value={t.id} />
      <div className="grid">
        <label>
          Nome
          <input name="name" defaultValue={t.name} minLength={2} maxLength={80} />
        </label>
        <PlanFields deviceLimit={t.deviceLimit} modules={t.modules} />
      </div>
      {state?.error && <div className="alert error">{state.error}</div>}
      <div className="row">
        <button className="primary" disabled={pending}>
          Salvar
        </button>
        <button
          type="submit"
          name="status"
          value={suspending ? "suspended" : "active"}
          className={suspending ? "danger" : undefined}
          disabled={pending}
          onClick={(e) =>
            suspending &&
            ask.click(e, {
              title: `Suspender ${t.name}?`,
              message: "Os usuários da empresa saem na hora e não entram até reativar. Os coletores continuam funcionando.",
              confirmLabel: "Suspender",
              danger: true,
            })
          }
        >
          {suspending ? "Suspender" : "Reativar"}
        </button>
      </div>
    </form>
  );
}

/** Linha de uma empresa na tabela (computador). "Editar" abre a edição numa linha própria logo abaixo. */
export function TenantRow({ tenant: t, current }: { tenant: PlatformTenant; current: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <tr>
        <td>
          <strong>{t.name}</strong> {current && <span className="badge blue">você está nela</span>}
          <div className="muted small mono">
            {t.slug} · desde {dateTime(t.createdAt)}
          </div>
        </td>
        <td>
          <StatusBadge status={t.status} />
        </td>
        <td className="small">
          <DevicesUsage t={t} />
        </td>
        <td className="small">{planLabel(t)}</td>
        <td className="mono">{t.users}</td>
        <td className="small">{t.lastSeenAt ? ago(t.lastSeenAt) : "—"}</td>
        <td style={{ textAlign: "right" }}>
          <TenantActions t={t} open={open} toggle={() => setOpen((v) => !v)} />
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={7} style={{ background: "var(--subtle)" }}>
            <TenantEditForm t={t} />
          </td>
        </tr>
      )}
    </>
  );
}

/** Card de uma empresa (celular): os mesmos dados da linha da tabela, sem rolagem lateral. */
export function TenantCard({ tenant: t, current }: { tenant: PlatformTenant; current: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <article className="tenant-card">
      <header className="tenant-card-head">
        <div style={{ minWidth: 0 }}>
          <strong>{t.name}</strong>
          <div className="muted small mono">
            {t.slug} · desde {dateTime(t.createdAt)}
          </div>
        </div>
        <StatusBadge status={t.status} />
      </header>
      {current && <span className="badge blue">você está nela</span>}
      <dl className="tenant-facts">
        <div>
          <dt>Coletores</dt>
          <dd>
            <DevicesUsage t={t} />
          </dd>
        </div>
        <div>
          <dt>Plano</dt>
          <dd>{planLabel(t)}</dd>
        </div>
        <div>
          <dt>Usuários</dt>
          <dd className="mono">{t.users}</dd>
        </div>
        <div>
          <dt>Último contato</dt>
          <dd>{t.lastSeenAt ? ago(t.lastSeenAt) : "—"}</dd>
        </div>
      </dl>
      <TenantActions t={t} open={open} toggle={() => setOpen((v) => !v)} full />
      {open && (
        <div className="tenant-card-edit">
          <TenantEditForm t={t} />
        </div>
      )}
    </article>
  );
}
