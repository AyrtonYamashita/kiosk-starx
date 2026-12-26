"use client";

import { browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useState } from "react";
import { Badge, Button, ConfirmDialog, Field, Icon, Input, Modal, useToast } from "@/ds";
import {
  confirmTotp,
  deletePasskey,
  disableTotp,
  generateRecoveryCodes,
  registerPasskeyFinish,
  registerPasskeyOptions,
  setupTotp,
} from "@/lib/actions";
import type { MfaInfo } from "@/lib/api";
import { useClientValue } from "@/lib/client";
import { TZ } from "@/lib/format";
import { createCredential, passkeyError, suggestedName } from "@/lib/passkey-client";
import { useRun } from "../devices/[id]/DeviceForms";
import { SectionHead } from "./Row";
import { useToastAction } from "./useToastAction";
import s from "./account.module.css";

const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ });

/** Verificação em duas etapas: passkeys, app autenticador e códigos de recuperação (o e-mail é o padrão). */
export function Security({ mfa }: { mfa: MfaInfo }) {
  const on = mfa.passkeys.length > 0 || mfa.totp.enabled;
  return (
    <>
      <SectionHead
        title="Verificação em duas etapas"
        hint={
          <>
            {mfa.email ? (
              <>
                Sem passkey nem app, o código de entrada vai por e-mail para <span className={s.mono}>{mfa.email}</span>.
              </>
            ) : (
              "Sem passkey nem app, o código de entrada iria por e-mail, mas a conta não tem e-mail: peça a um administrador."
            )}
          </>
        }
        actions={
          <Badge tone={on ? "success" : "neutral"} icon={on ? "seguranca" : "email"}>
            {on ? "2FA ativo" : "2FA por e-mail"}
          </Badge>
        }
      />
      <Passkeys passkeys={mfa.passkeys} />
      <Totp enabled={mfa.totp.enabled} since={mfa.totp.since} />
      <Recovery left={mfa.recoveryCodesLeft} />
    </>
  );
}

/* ───────── passkeys ───────── */

function Passkeys({ passkeys }: { passkeys: MfaInfo["passkeys"] }) {
  const supported = useClientValue(browserSupportsWebAuthn, true);
  const [open, setOpen] = useState(false);
  const { run } = useRun();
  return (
    <section className={s.sub}>
      <SectionHead
        level={3}
        title="Passkeys"
        hint="Entre com a digital, o rosto ou o PIN do aparelho (Windows Hello, celular, chave de segurança), sem senha nem código."
        actions={
          supported && (
            <Button size="sm" variant="secondary" icon="mais" onClick={() => setOpen(true)}>
              Adicionar passkey
            </Button>
          )
        }
      />
      {!supported && <p className={s.note}>Este navegador não aceita passkeys.</p>}
      {passkeys.length > 0 && (
        <ul className={s.list}>
          {passkeys.map((p) => (
            <li key={p.id} className={s.item}>
              <span className={s.itemIcon}>
                <Icon name="chave" size={18} />
              </span>
              <span className={s.itemText}>
                <span className={s.itemTitle}>
                  {p.name}
                  {p.synced && (
                    <Badge tone="neutral" icon={false}>
                      Sincronizada
                    </Badge>
                  )}
                </span>
                <span className={s.itemSub}>
                  Desde {day(p.createdAt)} · {p.lastUsedAt ? `usada em ${day(p.lastUsedAt)}` : "ainda não usada"}
                </span>
              </span>
              <ConfirmDialog
                title={`Remover a passkey “${p.name}”?`}
                description="Ela deixa de entrar no painel. Dá para cadastrar de novo depois."
                confirmLabel="Remover"
                onConfirm={() => run(deletePasskey, { id: p.id }, { title: "Passkey removida", message: "Ela não entra mais no painel." })}
                trigger={
                  <Button size="sm" variant="tertiary">
                    Remover
                  </Button>
                }
              />
            </li>
          ))}
        </ul>
      )}
      <Modal open={open} onOpenChange={setOpen} title="Adicionar passkey" description="Confirme a senha; depois o navegador pede a biometria ou o PIN." modalLock>
        <AddPasskey onDone={() => setOpen(false)} />
      </Modal>
    </section>
  );
}

function AddPasskey({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(suggestedName);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const start = await registerPasskeyOptions(password);
      if (start.error || !start.options || !start.challengeId) throw new Error(start.error ?? "Não foi possível começar.");
      const response = await createCredential(start.options);
      const done = await registerPasskeyFinish(start.challengeId, response, name.trim() || "Passkey");
      if (done.error) throw new Error(done.error);
      toast.show({ tone: "success", title: "Passkey adicionada", message: "Na tela de entrada, use “Entrar com passkey”." });
      onDone();
      router.refresh();
    } catch (err) {
      setError(passkeyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={add} className={s.modalForm}>
      <Field label="Nome" hint="Para reconhecer depois (por exemplo, o aparelho)">
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
      </Field>
      <Field label="Senha atual" error={error ?? undefined}>
        <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
      </Field>
      <div className={s.modalFoot}>
        <Button type="button" variant="secondary" onClick={onDone} disabled={busy}>
          Cancelar
        </Button>
        <Button type="submit" icon="chave" loading={busy}>
          {busy ? "Aguardando a biometria" : "Continuar"}
        </Button>
      </div>
    </form>
  );
}

/* ───────── app autenticador ───────── */

function Totp({ enabled, since }: { enabled: boolean; since: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <section className={s.sub}>
      <SectionHead
        level={3}
        title={
          <span className={s.inline}>
            Aplicativo autenticador
            {enabled && (
              <Badge tone="success" icon={false}>
                Configurado
              </Badge>
            )}
          </span>
        }
        hint={
          enabled
            ? `Códigos de 6 dígitos a cada 30 segundos${since ? `, ativo desde ${day(since)}` : ""}. O e-mail fica como alternativa.`
            : "Opcional. Com o app ativo, a entrada pede o código do celular em vez de mandar e-mail."
        }
        actions={
          <Button size="sm" variant={enabled ? "tertiary" : "secondary"} icon={enabled ? undefined : "celular"} onClick={() => setOpen(true)}>
            {enabled ? "Desativar" : "Configurar"}
          </Button>
        }
      />
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={enabled ? "Desativar o app autenticador" : "Configurar o app autenticador"}
        description={enabled ? "O código de entrada volta a ir por e-mail." : undefined}
        tone={enabled ? "warning" : undefined}
        modalLock
      >
        {enabled ? <TotpDisable onDone={() => setOpen(false)} /> : <TotpSetup onDone={() => setOpen(false)} />}
      </Modal>
    </section>
  );
}

function TotpSetup({ onDone }: { onDone: () => void }) {
  const [setup, startSetup, starting] = useActionState(setupTotp, undefined);
  const [, confirm, confirming] = useToastAction(
    async (prev, form) => {
      const r = await confirmTotp(prev, form);
      if (r?.ok) onDone();
      return r;
    },
    { title: "App autenticador ativado", message: "Na próxima entrada, o código é pedido pelo app." },
    "Código não conferiu",
  );
  const [code, setCode] = useState("");

  if (!setup?.secret || !setup.svg)
    return (
      <form action={startSetup} className={s.modalForm}>
        <Field label="Senha atual" error={setup?.error}>
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
        <div className={s.modalFoot}>
          <Button type="button" variant="secondary" onClick={onDone} disabled={starting}>
            Cancelar
          </Button>
          <Button type="submit" loading={starting}>
            Continuar
          </Button>
        </div>
      </form>
    );

  return (
    <form action={confirm} className={s.modalForm}>
      <p className={s.step}>1. No app autenticador (Google Authenticator, Microsoft Authenticator, Authy…), adicione uma conta lendo o QR Code.</p>
      <div
        className={s.qr}
        role="img"
        aria-label="QR Code do app autenticador"
        // SVG gerado no servidor pela biblioteca qrcode, a partir do otpauth:// da API
        dangerouslySetInnerHTML={{ __html: setup.svg }}
      />
      <p className={s.note}>
        Sem câmera? Digite a chave: <span className={s.mono}>{setup.secret.match(/.{1,4}/g)?.join(" ")}</span>
      </p>
      <Field label="2. Código de 6 dígitos que aparece no app">
        <Input
          name="code"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="123456"
          mono
          className={s.code}
          required
        />
      </Field>
      <div className={s.modalFoot}>
        <Button type="button" variant="secondary" onClick={onDone} disabled={confirming}>
          Cancelar
        </Button>
        <Button type="submit" icon="check" loading={confirming} disabled={code.length !== 6}>
          Ativar
        </Button>
      </div>
    </form>
  );
}

function TotpDisable({ onDone }: { onDone: () => void }) {
  const [, disable, pending] = useToastAction(
    async (prev, form) => {
      const r = await disableTotp(prev, form);
      if (r?.ok) onDone();
      return r;
    },
    { title: "App autenticador desativado", message: "O código volta a ir por e-mail." },
    "Não foi possível desativar",
  );
  return (
    <form action={disable} className={s.modalForm}>
      <Field label="Senha atual">
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      <div className={s.modalFoot}>
        <Button type="button" variant="secondary" onClick={onDone} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" variant="danger" loading={pending}>
          Desativar
        </Button>
      </div>
    </form>
  );
}

/* ───────── códigos de recuperação ───────── */

function Recovery({ left }: { left: number }) {
  const toast = useToast();
  const [state, generate, pending] = useActionState(generateRecoveryCodes, undefined);
  const [confirm, setConfirm] = useState(false);
  const codes = state?.codes;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(codes!.join("\n"));
      toast.show({ tone: "success", title: "Códigos copiados" });
    } catch {
      toast.show({ tone: "warning", title: "Não foi possível copiar", message: "Selecione os códigos e copie à mão." });
    }
  };

  return (
    <section className={s.sub}>
      <SectionHead
        level={3}
        title="Códigos de recuperação"
        hint={
          left > 0
            ? `${left} ${left === 1 ? "código ainda vale" : "códigos ainda valem"}. Servem para entrar sem passkey, app ou e-mail; cada um vale uma vez.`
            : "Nenhum código válido. Gere códigos para entrar se perder o acesso à passkey, ao app e ao e-mail."
        }
        actions={
          <Button
            size="sm"
            variant="secondary"
            icon="sincronizar"
            loading={pending}
            onClick={() => (left > 0 ? setConfirm(true) : startTransition(() => generate()))}
          >
            {left > 0 ? "Gerar novos" : "Gerar códigos"}
          </Button>
        }
      />
      {state?.error && <p className={s.error}>{state.error}</p>}
      {codes && (
        <div className={s.codes} role="region" aria-label="Códigos de recuperação novos">
          <p className={s.codesWarn}>
            <Icon name="alerta" size={16} />
            Guarde estes códigos agora: eles não aparecem de novo.
          </p>
          <ul className={s.codeGrid}>
            {codes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <Button size="sm" variant="secondary" icon="copiar" onClick={copy}>
            Copiar
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Gerar códigos novos?"
        description="Os códigos de recuperação anteriores deixam de valer."
        tone="warning"
        confirmLabel="Gerar códigos"
        onConfirm={() => {
          setConfirm(false);
          startTransition(() => generate());
        }}
      />
    </section>
  );
}
