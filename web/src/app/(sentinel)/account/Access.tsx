"use client";

import { useState } from "react";
import { Badge, Button, ConfirmDialog, Icon, type IconName } from "@/ds";
import { endMySession, endOtherSessions, forgetBrowser } from "@/lib/actions";
import type { MfaInfo, SessionInfo } from "@/lib/api";
import { ago, dateTime, TZ } from "@/lib/format";
import { useRun } from "../devices/[id]/DeviceForms";
import { browserName, SectionHead } from "./Row";
import s from "./account.module.css";

const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ });
const kindIcon = (ua: string | null): IconName => (ua && /Android|iPhone|iPad|Mobile/.test(ua) ? "celular" : "sessoes");

/** Acessos: navegadores que não pedem o segundo passo e sessões abertas da conta. */
export function Access({ mfa, sessions, idleHours }: { mfa: MfaInfo; sessions: SessionInfo[]; idleHours: number }) {
  const { run } = useRun();
  const [now] = useState(() => Date.now());
  const others = sessions.filter((x) => !x.current);

  return (
    <>
      <SectionHead title="Acessos" hint="Onde sua conta está aberta e quais navegadores pulam o segundo passo." />

      <section className={s.sub}>
        <SectionHead
          level={3}
          title="Navegadores confiáveis"
          hint={`Não pedem o segundo passo por ${mfa.trustDays} dias (a senha continua). Trocar a senha remove todos.`}
        />
        {mfa.trustedDevices.length === 0 ? (
          <p className={s.note}>Nenhum navegador confiável. Marque “Confiar neste navegador” ao entrar para não repetir o código.</p>
        ) : (
          <ul className={s.list}>
            {mfa.trustedDevices.map((d) => (
              <li key={d.id} className={s.item}>
                <span className={s.itemIcon}>
                  <Icon name={kindIcon(d.userAgent)} size={18} />
                </span>
                <span className={s.itemText}>
                  <span className={s.itemTitle}>{browserName(d.userAgent)}</span>
                  <span className={s.itemSub}>
                    <span className={s.mono}>{d.ip ?? "IP desconhecido"}</span> · Confiável desde {day(d.createdAt)}, até {day(d.expiresAt)}
                  </span>
                </span>
                <ConfirmDialog
                  title="Remover este navegador?"
                  description={`${browserName(d.userAgent)}${d.ip ? `, IP ${d.ip}` : ""}. Ele volta a pedir o segundo passo na próxima entrada.`}
                  confirmLabel="Remover"
                  onConfirm={() => run(forgetBrowser, { id: d.id }, { title: "Navegador removido", message: "Ele volta a pedir o segundo passo." })}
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
      </section>

      <section className={s.sub}>
        <SectionHead
          level={3}
          title="Sessões ativas"
          hint={`Onde sua conta está aberta agora. Uma sessão parada por ${idleHours} h se encerra sozinha.`}
          actions={
            others.length > 0 && (
              <ConfirmDialog
                title="Encerrar as outras sessões?"
                description={`${others.length} ${others.length === 1 ? "sessão será encerrada" : "sessões serão encerradas"}. Só esta continua aberta; quem estiver nas outras precisa entrar de novo.`}
                confirmLabel="Encerrar as outras"
                onConfirm={() => run(endOtherSessions, {}, { title: "Outras sessões encerradas", message: "Só esta sessão continua aberta." })}
                trigger={
                  <Button size="sm" variant="secondary" icon="sair">
                    Encerrar as outras
                  </Button>
                }
              />
            )
          }
        />
        <ul className={s.list}>
          {sessions.map((x) => (
            <li key={x.id} className={s.item}>
              <span className={s.itemIcon}>
                <Icon name={kindIcon(x.userAgent)} size={18} />
              </span>
              <span className={s.itemText}>
                <span className={s.itemTitle}>
                  {browserName(x.userAgent)}
                  {x.current && (
                    <Badge tone="info" icon={false}>
                      Esta sessão
                    </Badge>
                  )}
                </span>
                <span className={s.itemSub} suppressHydrationWarning>
                  <span className={s.mono}>{x.ip ?? "IP desconhecido"}</span> · Entrou em {dateTime(x.createdAt)} · Ativa {ago(x.lastUsedAt, now)}
                </span>
              </span>
              {!x.current && (
                <ConfirmDialog
                  title="Encerrar esta sessão?"
                  description={`${browserName(x.userAgent)}${x.ip ? `, IP ${x.ip}` : ""}. Quem estiver nela precisa entrar de novo.`}
                  confirmLabel="Encerrar"
                  onConfirm={() => run(endMySession, { id: x.id }, { title: "Sessão encerrada", message: "O acesso foi removido." })}
                  trigger={
                    <Button size="sm" variant="tertiary">
                      Encerrar
                    </Button>
                  }
                />
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
