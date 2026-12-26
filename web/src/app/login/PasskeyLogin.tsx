"use client";

import { browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Icon } from "@/ds";
import { passkeyLoginFinish, passkeyLoginOptions } from "@/lib/actions";
import { useClientValue } from "@/lib/client";
import { getAssertion, passkeyError } from "@/lib/passkey-client";
import s from "./login.module.css";

/** "Entrar com passkey": sem usuário, senha nem código (a passkey já é o aparelho + biometria/PIN). */
export function PasskeyLogin() {
  const router = useRouter();
  const supported = useClientValue(browserSupportsWebAuthn, false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!supported) return null;

  async function go() {
    setBusy(true);
    setError(null);
    try {
      const start = await passkeyLoginOptions();
      if (start.error || !start.options || !start.challengeId) throw new Error(start.error ?? "Não foi possível começar.");
      const response = await getAssertion(start.options);
      const done = await passkeyLoginFinish(start.challengeId, response);
      if (done.error) throw new Error(done.error);
      router.replace("/");
      router.refresh();
    } catch (e) {
      setError(passkeyError(e));
      setBusy(false);
    }
  }

  return (
    <>
      <div className={s.or} aria-hidden>
        <span />
        ou
        <span />
      </div>
      <Button variant="secondary" size="lg" block icon="chave" onClick={go} loading={busy}>
        {busy ? "Aguardando confirmação…" : "Entrar com passkey"}
      </Button>
      {error && (
        <p className={`${s.alert} ${s.alertDanger}`} role="alert">
          <Icon name="erro" size={18} />
          {error}
        </p>
      )}
    </>
  );
}
