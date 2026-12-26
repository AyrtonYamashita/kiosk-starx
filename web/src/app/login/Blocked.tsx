"use client";

import { useEffect, useState } from "react";
import { Button, Icon } from "@/ds";
import s from "./login.module.css";

const clock = (ms: number) => new Date(ms).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

/** Bloqueio temporário (Proto-Login, "Bloquear conta"): até quando, a contagem e voltar ao login. */
export function Blocked({ retryAfterSec, at, onBack }: { retryAfterSec: number; at: number; onBack: () => void }) {
  const until = at + retryAfterSec * 1000;
  const [left, setLeft] = useState(retryAfterSec);
  useEffect(() => {
    const t = setInterval(() => setLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000))), 1000);
    return () => clearInterval(t);
  }, [until]);
  const min = Math.max(1, Math.ceil(retryAfterSec / 60));
  return (
    <div className={s.stack}>
      <div className={s.head}>
        <h1 className={s.title}>Acesso bloqueado por {min} {min === 1 ? "minuto" : "minutos"}</h1>
        <p className={s.lead}>Houve muitas tentativas de entrar com senha incorreta. Por segurança, o acesso a esta conta ficou suspenso.</p>
      </div>
      <p className={`${s.alert} ${s.alertDanger}`} role="alert">
        <Icon name="alerta" size={18} />
        Tente de novo às {clock(until)}. Se não foi você, troque sua senha assim que entrar.
      </p>
      <p className={s.release} aria-live="off">
        <Icon name="relogio" size={18} />
        {left > 0 ? (
          <>
            Liberação em <strong className={s.mono}>{mmss(left)}</strong>
          </>
        ) : (
          "Liberado: já pode entrar de novo."
        )}
      </p>
      <Button variant="secondary" size="lg" block onClick={onBack}>
        Voltar ao login
      </Button>
    </div>
  );
}
