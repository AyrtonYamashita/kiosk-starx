"use client";

import { useEffect, useRef, useState } from "react";
import { Button, ConfirmDialog, Field, Modal, Textarea, useToast } from "@/ds";
import { sendCommand } from "@/lib/actions";
import type { Command, Screenshot } from "@/lib/api";
import { ago, TZ } from "@/lib/format";
import { PilotSwitch } from "./DeviceForms";
import s from "./device.module.css";

const MESSAGE_MAX = 200;
/** Uma captura recebida há menos que isso fica no botão "Visualizar captura". */
const RECENT_MS = 30 * 60_000;

const hm = (iso: string) =>
  new Date(iso).toLocaleTimeString("pt-BR", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
  });
const received = (shot: Screenshot) =>
  `Recebida às ${hm(shot.createdAt)}${shot.width && shot.height ? `, ${shot.width} por ${shot.height}` : ""}`;

/**
 * Comandos do aparelho (Proto-Dispositivo): Reiniciar (2 colunas), Captura de tela, Bloquear tela e Enviar mensagem.
 * A captura muda de cara: enviada = "Capturando…"; recebida no servidor = "Visualizar captura" (2 colunas), com aviso.
 * Chegam no próximo contato do aparelho (até 30 s); a página se atualiza a cada 2 s enquanto há comando pendente.
 */
export function CommandsTab({
  deviceId,
  name,
  who,
  commands,
  screenshots,
  oldApp,
  appVersion,
  pilot,
}: {
  deviceId: string;
  name: string;
  /** "COL-0219, Rita Alves" nas confirmações */
  who: string;
  commands: Command[];
  screenshots: Screenshot[];
  oldApp: boolean;
  appVersion: string | null;
  /** coletor piloto (null nos celulares, que não têm pilotos) */
  pilot: boolean | null;
}) {
  const toast = useToast();
  const [sending, setSending] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [messageOpen, setMessageOpen] = useState(false);
  const [viewer, setViewer] = useState(false);
  const [openedAt] = useState(() => Date.now());

  const shotCmd = [...commands]
    .filter((c) => c.type === "screenshot")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const capturing =
    !!shotCmd && (shotCmd.status === "pending" || shotCmd.status === "sent");
  const latest = screenshots[0] ?? null;
  const recent =
    !!latest &&
    !capturing &&
    (new Date(latest.createdAt).getTime() >= openedAt - RECENT_MS ||
      (!!shotCmd &&
        latest.createdAt >= shotCmd.createdAt &&
        shotCmd.status === "ok"));

  // captura nova chegou enquanto a página estava aberta: avisa
  const seen = useRef(latest?.id ?? null);
  useEffect(() => {
    if (!latest || latest.id === seen.current) return;
    seen.current = latest.id;
    toast.show({
      tone: "success",
      title: "Captura recebida",
      message: `A captura de ${name} chegou ao servidor.`,
      action: { label: "Ver", onClick: () => setViewer(true) },
    });
  }, [latest, name, toast]);

  const send = async (
    type: string,
    fields: Record<string, string> = {},
    ok?: { title: string; message: string },
  ) => {
    setSending(type);
    const form = new FormData();
    form.append("deviceId", deviceId);
    form.append("type", type);
    for (const [k, v] of Object.entries(fields)) form.append(k, v);
    const r = await sendCommand(undefined, form);
    setSending(null);
    if (r?.error) {
      toast.show({
        tone: "danger",
        title: "Não foi possível enviar",
        message: r.error,
      });
      return false;
    }
    toast.show({
      tone: "success",
      title: ok?.title ?? "Comando enviado",
      message: ok?.message,
    });
    return true;
  };
  const sent = (label: string) => ({
    title: "Comando enviado",
    message: `${label} enviado para ${name}.`,
  });
  const mustSucceed = async (p: Promise<boolean>) => {
    if (!(await p)) throw new Error("falhou");
  };

  const captureButton = capturing ? (
    <Button variant="secondary" icon="captura" loading disabled block>
      Capturando…
    </Button>
  ) : (
    <Button
      variant="secondary"
      icon="captura"
      block
      loading={sending === "screenshot"}
      onClick={() =>
        send(
          "screenshot",
          {},
          {
            title: "Comando enviado",
            message: `Captura de tela pedida a ${name}. Chega em até 30 s.`,
          },
        )
      }
    >
      Captura de tela
    </Button>
  );
  const lockButton = (
    <ConfirmDialog
      tone="warning"
      title="Bloquear a tela?"
      description="A tela é bloqueada. A pessoa precisa desbloquear para continuar."
      confirmLabel="Bloquear tela agora"
      onConfirm={() => mustSucceed(send("lock", {}, sent("Bloquear tela")))}
      trigger={
        <Button variant="secondary" icon="cadeado" block>
          Bloquear tela
        </Button>
      }
    >
      <p className={s.confirmWho}>Aparelho: {who}.</p>
    </ConfirmDialog>
  );
  const messageButton = (
    <Modal
      open={messageOpen}
      onOpenChange={(o) => {
        setMessageOpen(o);
        if (!o) setMessage("");
      }}
      title="Enviar mensagem ao aparelho"
      description={`A mensagem aparece na tela do aparelho ${who}.`}
      modalLock={message.length > 0}
      trigger={
        <Button variant="secondary" icon="mensagem" block>
          Enviar mensagem
        </Button>
      }
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => setMessageOpen(false)}
            disabled={sending === "message"}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form="device-message"
            loading={sending === "message"}
            disabled={!message.trim()}
          >
            Enviar mensagem
          </Button>
        </>
      }
    >
      <form
        id="device-message"
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await send(
              "message",
              { text: message.trim() },
              {
                title: "Mensagem enviada",
                message: `A mensagem foi enviada para ${name}.`,
              },
            )
          ) {
            setMessageOpen(false);
            setMessage("");
          }
        }}
      >
        <Field label="Mensagem" hint={`${message.length} de ${MESSAGE_MAX}`}>
          <Textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={MESSAGE_MAX}
            rows={4}
            placeholder="Escreva a mensagem"
            autoFocus
          />
        </Field>
      </form>
    </Modal>
  );

  return (
    <section className={s.section} aria-labelledby="cmd-title">
      <h2 id="cmd-title" className={s.sectionTitle}>
        Comandos
      </h2>
      {oldApp && (
        <p className={s.warnNote} role="note">
          O app do aparelho ({appVersion ?? "versão desconhecida"}) ainda não
          entende comandos. Atualize para a 0.4.0 ou mais nova.
        </p>
      )}
      <div className={s.cmdGrid}>
        <ConfirmDialog
          title="Reiniciar aparelho?"
          description="O aparelho reinicia e fica fora do ar por cerca de 1 minuto."
          confirmLabel="Reiniciar aparelho"
          onConfirm={() => mustSucceed(send("reboot", {}, sent("Reiniciar")))}
          trigger={
            <Button
              variant="secondary"
              icon="reiniciar"
              block
              className={s.span2}
            >
              Reiniciar
            </Button>
          }
        >
          <p className={s.confirmWho}>Aparelho: {who}.</p>
        </ConfirmDialog>
        {recent && latest ? (
          <>
            <div className={s.span2}>
              <Button icon="visualizar" block onClick={() => setViewer(true)}>
                Visualizar captura
              </Button>
              <p className={s.cmdNote}>{received(latest)}</p>
            </div>
            {lockButton}
            {messageButton}
          </>
        ) : (
          <>
            {captureButton}
            {lockButton}
            <div className={s.span2}>{messageButton}</div>
          </>
        )}
      </div>
      {pilot !== null && (
        <div className={s.pilot}>
          <PilotSwitch id={deviceId} pilot={pilot} />
        </div>
      )}
      <p className={s.hint}>
        Os comandos chegam no próximo contato do aparelho, em até 30 s.
        {latest && !recent && (
          <>
            {" "}
            <button
              type="button"
              className={s.linkBtn}
              onClick={() => setViewer(true)}
            >
              Ver a última captura ({ago(latest.createdAt)})
            </button>
          </>
        )}
      </p>

      {latest && (
        <Modal
          open={viewer}
          onOpenChange={setViewer}
          size="lg"
          title="Captura de tela"
          description={`${name}, ${new Date(latest.createdAt).toLocaleString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`}
          footer={
            <>
              <Button
                variant="tertiary"
                icon="captura"
                className={s.footerStart}
                disabled={capturing}
                loading={sending === "screenshot"}
                onClick={async () => {
                  if (
                    await send(
                      "screenshot",
                      {},
                      {
                        title: "Comando enviado",
                        message: `Nova captura pedida a ${name}. Chega em até 30 s.`,
                      },
                    )
                  )
                    setViewer(false);
                }}
              >
                Nova captura
              </Button>
              <Button
                variant="secondary"
                icon="baixar"
                onClick={() => {
                  const a = document.createElement("a");
                  a.href = `/screenshots/${latest.id}`;
                  a.download = `captura-${name}-${latest.createdAt.slice(0, 16).replace(/[:T]/g, "-")}.png`;
                  a.click();
                }}
              >
                Baixar imagem
              </Button>
              <Button onClick={() => setViewer(false)}>Fechar</Button>
            </>
          }
        >
          <div className={s.shotFrame}>
            {/* eslint-disable-next-line @next/next/no-img-element -- imagem protegida, servida pelo próprio painel */}
            <img
              src={`/screenshots/${latest.id}`}
              alt={`Captura de tela de ${name}`}
              className={s.shot}
            />
          </div>
        </Modal>
      )}
    </section>
  );
}
