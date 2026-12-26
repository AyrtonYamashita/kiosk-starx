"use client";

import { browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useState } from "react";
import { Badge, Button, Checkbox, Field, Icon, Input, type IconName } from "@/ds";
import { cancelMfa, mfaPasskeyFinish, mfaPasskeyOptions, resendMfaCode, verifyMfa } from "@/lib/actions";
import { useClientValue } from "@/lib/client";
import { getAssertion, passkeyError } from "@/lib/passkey-client";
import s from "../login.module.css";

export type Method = "passkey" | "totp" | "email" | "recovery";
type CodeMethod = Exclude<Method, "passkey">;

/** E-mail e recuperação: ABCD-2345 (maiúsculas, hífen no meio). App: 6 dígitos. */
function formatInput(method: CodeMethod, raw: string): string {
  if (method === "totp") return raw.replace(/\D/g, "").slice(0, 6);
  const v = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  return v.length > 4 ? `${v.slice(0, 4)}-${v.slice(4)}` : v;
}
const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

/**
 * Segundo passo (Proto-Login): com mais de um método, "Confirme que é você" lista as opções (passkey recomendada);
 * depois a tela do método. Só o e-mail (o código já saiu): vai direto para ele.
 */
export function VerifyForm({
  methods,
  emailHint,
  codeSent,
  trustDays,
  initialWaitSec,
  who,
}: {
  methods: Method[];
  emailHint: string | null;
  codeSent: boolean;
  trustDays: number;
  initialWaitSec: number;
  who: string | null;
}) {
  const router = useRouter();
  const canPasskey = useClientValue(browserSupportsWebAuthn, true);
  const usable = methods.filter((m) => m !== "recovery" && (m !== "passkey" || canPasskey));
  const [chosen, setChosen] = useState<Method | null>(null);
  // um método só (ou nenhum além da recuperação): sem a tela de escolha
  const method: Method | null = chosen ?? (usable.length === 1 ? usable[0] : usable.length === 0 ? "recovery" : null);
  const [code, setCode] = useState("");
  const [trust, setTrust] = useState(false);
  const [state, action, pending] = useActionState(verifyMfa, undefined);
  const [wait, setWait] = useState(initialWaitSec);
  const [resendState, resend, resending] = useActionState(async (prev: Awaited<ReturnType<typeof resendMfaCode>>) => {
    const r = await resendMfaCode(prev);
    if (r?.retryAfterSec) setWait(r.retryAfterSec);
    return r;
  }, undefined);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyErr, setPasskeyErr] = useState<string | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const pick = (m: Method) => {
    setChosen(m);
    setCode("");
    setPasskeyErr(null);
    // escolheu o e-mail sem código enviado: pede um
    if (m === "email" && !codeSent && !resendState?.ok && wait <= 0) startTransition(() => resend());
    if (m === "passkey") void startPasskey();
  };

  async function startPasskey() {
    setPasskeyBusy(true);
    setPasskeyErr(null);
    try {
      const start = await mfaPasskeyOptions();
      if (start.error || !start.options || !start.challengeId) throw new Error(start.error ?? "Não foi possível começar.");
      const response = await getAssertion(start.options);
      const done = await mfaPasskeyFinish(start.challengeId, response, trust);
      if (done.error) throw new Error(done.error);
      router.replace("/");
      router.refresh();
    } catch (e) {
      setPasskeyErr(passkeyError(e));
      setPasskeyBusy(false);
    }
  }

  const trustBox = <Checkbox name="trust" checked={trust} onChange={(e) => setTrust(e.target.checked)} label={`Confiar neste navegador por ${trustDays} dias`} />;
  const footer = (
    <div className={s.links}>
      {usable.length > 1 && method && (
        <button type="button" className={s.link} onClick={() => setChosen(null)}>
          Usar outro método
        </button>
      )}
      {method !== "recovery" && methods.includes("recovery") && (
        <button type="button" className={s.link} onClick={() => pick("recovery")}>
          Usar código de recuperação
        </button>
      )}
      <form action={cancelMfa}>
        <button className={s.link}>Voltar e entrar com outra conta</button>
      </form>
    </div>
  );

  /* ---------------------------------------------------------------- escolha do método */
  if (!method) {
    const OPTIONS: Record<Exclude<Method, "recovery">, { icon: IconName; title: string; sub: string }> = {
      passkey: { icon: "chave", title: "Passkey", sub: "Use biometria ou chave de segurança" },
      totp: { icon: "celular", title: "App autenticador", sub: "Código de 6 dígitos do seu aplicativo" },
      email: { icon: "email", title: "Código por e-mail", sub: emailHint ? `Receber um código em ${emailHint}` : "Código de 8 caracteres" },
    };
    return (
      <div className={s.stack}>
        <div className={s.head}>
          <h1 className={s.title}>Confirme que é você</h1>
          <p className={s.lead}>Escolha como quer confirmar o acesso{who ? ` de ${who}` : ""}.</p>
        </div>
        <ul className={s.methods}>
          {usable.map((m) => {
            const o = OPTIONS[m as Exclude<Method, "recovery">];
            return (
              <li key={m}>
                <button type="button" className={s.method} onClick={() => pick(m)}>
                  <span className={s.methodIcon} aria-hidden>
                    <Icon name={o.icon} size={20} />
                  </span>
                  <span className={s.methodText}>
                    <span className={s.methodTitle}>
                      {o.title}
                      {m === "passkey" && <Badge tone="success">Recomendado</Badge>}
                    </span>
                    <span className={s.methodSub}>{o.sub}</span>
                  </span>
                  <Icon name="seta-direita" size={18} className={s.methodGo} />
                </button>
              </li>
            );
          })}
        </ul>
        {trustBox}
        {footer}
      </div>
    );
  }

  /* ---------------------------------------------------------------- passkey */
  if (method === "passkey") {
    return (
      <div className={s.stack}>
        <div className={s.head}>
          <h1 className={s.title}>Confirme com sua passkey</h1>
          <p className={s.lead}>Seu navegador vai pedir biometria, PIN ou chave de segurança. Siga as instruções na janela que abriu.</p>
        </div>
        {trustBox}
        {passkeyErr && (
          <p className={`${s.alert} ${s.alertDanger}`} role="alert">
            <Icon name="erro" size={18} />
            {passkeyErr}
          </p>
        )}
        <Button size="lg" block icon="chave" onClick={startPasskey} loading={passkeyBusy}>
          {passkeyBusy ? "Aguardando confirmação…" : "Usar passkey"}
        </Button>
        {footer}
      </div>
    );
  }

  /* ---------------------------------------------------------------- código (app, e-mail ou recuperação) */
  const TEXT: Record<CodeMethod, { title: string; lead: string; label: string; hint: string; placeholder: string; wrong: string }> = {
    totp: {
      title: "Digite o código do app",
      lead: "Abra seu aplicativo autenticador e informe o código de 6 dígitos de Sentinel MDM.",
      label: "Código de verificação",
      hint: "O código muda a cada 30 segundos",
      placeholder: "000000",
      wrong: "Código incorreto ou expirado. Aguarde o próximo e tente de novo.",
    },
    email: {
      title: "Digite o código do e-mail",
      lead: emailHint
        ? `Enviamos um código de acesso para ${emailHint}. Ele vale por 10 minutos.`
        : "Sua conta não tem e-mail cadastrado: use um código de recuperação ou peça ao administrador.",
      label: "Código de acesso",
      hint: "Use o código de 8 caracteres do e-mail",
      placeholder: "XXXX-XXXX",
      wrong: "Código incorreto. Confira o e-mail e tente de novo.",
    },
    recovery: {
      title: "Use um código de recuperação",
      lead: "Digite um dos seus códigos de recuperação. Cada um vale uma vez.",
      label: "Código de recuperação",
      hint: "8 caracteres, como ABCD-2345",
      placeholder: "XXXX-XXXX",
      wrong: "Código de recuperação incorreto.",
    },
  };
  const t = TEXT[method];
  const ready = method === "totp" ? code.length === 6 : code.replace("-", "").length === 8;
  const err = state?.error ? (/incorret|inválid/i.test(state.error) ? t.wrong : state.error) : null;
  return (
    <div className={s.stack}>
      <div className={s.head}>
        <h1 className={s.title}>{t.title}</h1>
        <p className={s.lead}>{t.lead}</p>
      </div>
      <form action={action} className={s.form}>
        <input type="hidden" name="method" value={method} />
        <Field label={t.label} hint={err ? undefined : t.hint} error={err ? `${err}${state?.attemptsLeft !== undefined ? ` Restam ${state.attemptsLeft} ${state.attemptsLeft === 1 ? "tentativa" : "tentativas"}.` : ""}` : undefined}>
          <Input
            key={method}
            appearance="underline"
            mono
            name="code"
            value={code}
            onChange={(e) => setCode(formatInput(method, e.target.value))}
            autoFocus
            autoComplete="one-time-code"
            inputMode={method === "totp" ? "numeric" : "text"}
            placeholder={t.placeholder}
            className={s.code}
            required
          />
        </Field>
        <input type="hidden" name="trust" value={trust ? "on" : ""} />
        {trustBox}
        <Button type="submit" size="lg" block loading={pending} disabled={!ready}>
          Confirmar e entrar
        </Button>
      </form>
      {method === "email" && emailHint && (
        <form action={resend} className={s.resend}>
          <button className={s.link} disabled={resending || wait > 0}>
            {wait > 0 ? `Reenviar em ${mmss(wait)}` : resending ? "Enviando…" : "Reenviar código"}
          </button>
        </form>
      )}
      {method === "totp" && methods.includes("email") && (
        <form action={resend} className={s.resend}>
          <button className={s.link} disabled={resending || wait > 0} onClick={() => setChosen("email")}>
            {wait > 0 ? `Sem o celular? Código por e-mail em ${mmss(wait)}` : "Sem o celular? Receber código por e-mail"}
          </button>
        </form>
      )}
      {resendState?.ok && (
        <p className={`${s.alert} ${s.alertOk}`} role="status">
          <Icon name="sucesso" size={18} />
          {resendState.ok}
        </p>
      )}
      {resendState?.error && (
        <p className={`${s.alert} ${s.alertWarn}`} role="alert">
          <Icon name="alerta" size={18} />
          {resendState.error}
        </p>
      )}
      {footer}
    </div>
  );
}
