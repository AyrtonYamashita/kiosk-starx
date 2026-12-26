"use client";

import { useEffect, useState, useTransition } from "react";
import { Badge, Button, Switch, useToast } from "@/ds";
import { pushSetEvents, pushSubscribe, pushTest, pushUnsubscribe, type PushEventKey } from "@/lib/actions";
import type { PushInfo } from "@/lib/api";
import { useClientValue } from "@/lib/client";
import { setAlertEvents, setPanelAlertsOn, usePanelAlertsOn } from "@/lib/panelAlerts";
import { Row, SectionHead } from "./Row";
import s from "./account.module.css";

/*
  Notificações. O servidor guarda UMA escolha de eventos por usuário, que vale para os avisos dentro do painel e para
  as notificações do celular; "No painel" liga e desliga por navegador e "No celular" é a inscrição deste aparelho.
  Por isso a tela não tem a matriz evento x canal do protótipo nem a coluna "Por e-mail" (não existe esse envio).
*/

const EVENTS: { key: PushEventKey; label: string; hint: string }[] = [
  { key: "start", label: "Carga iniciada", hint: "Quando um colaborador começa uma carga" },
  { key: "done", label: "Carga concluída", hint: "Quando todos os volumes são lidos" },
  { key: "stopped", label: "Carga encerrada sem concluir", hint: "Quando a carga fecha com volumes faltando (interrompida, sem sinal…)" },
  { key: "scan_error", label: "Erro na bipagem", hint: "Quando o SSW recusa um código (no máximo um aviso por carga a cada minuto)" },
];

/** "Desligar neste aparelho" fica marcado no navegador: sem isso, a reinscrição automática ligava de novo na volta. */
const PUSH_OFF_KEY = "starx.push.desligado";
const pushOff = () => {
  try {
    return localStorage.getItem(PUSH_OFF_KEY) === "1";
  } catch {
    return false;
  }
};
const setPushOff = (off: boolean) => {
  try {
    if (off) localStorage.setItem(PUSH_OFF_KEY, "1");
    else localStorage.removeItem(PUSH_OFF_KEY);
  } catch {}
};

type Support = "checking" | "ok" | "ios-browser" | "unsupported";

/** Chave pública VAPID (base64url) -> bytes, como o PushManager pede. */
function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function detect(): Support {
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) return "ok";
  // iPhone/iPad: o Safari só entrega notificações ao app instalado na tela inicial (iOS 16.4+)
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios ? "ios-browser" : "unsupported";
}

export function Notifications({ info }: { info: PushInfo }) {
  const toast = useToast();
  const support = useClientValue<Support>(detect, "checking");
  // null = ainda não perguntou nesta tela (vale o que o navegador já sabe)
  const [asked, setAsked] = useState<NotificationPermission | null>(null);
  const current = useClientValue<NotificationPermission>(() => ("Notification" in window ? Notification.permission : "default"), "default");
  const permission = asked ?? current;
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [events, setEvents] = useState(info.events);
  const panelOn = usePanelAlertsOn();
  // os avisos dentro do painel seguem a mesma escolha de eventos
  useEffect(() => setAlertEvents(info.events), [info.events]);
  const [busy, start] = useTransition();

  const here = endpoint !== null && info.subscriptions.some((x) => x.endpoint === endpoint);
  const total = info.subscriptions.length;

  useEffect(() => {
    if (detect() !== "ok") return;
    (async () => {
      // mantém o service worker atualizado e descobre se este navegador já está inscrito
      const reg = await navigator.serviceWorker.register("/sw.js").catch(() => null);
      const sub = await reg?.pushManager.getSubscription();
      setEndpoint(sub?.endpoint ?? null);
      if (sub && pushOff()) {
        // desligado aqui antes: desfaz a inscrição que o navegador ainda guardava, em vez de reinscrever
        await sub.unsubscribe().catch(() => undefined);
        setEndpoint(null);
        return;
      }
      // inscrito no navegador mas não no servidor (outro usuário entrou depois): reinscreve com este usuário
      if (sub && Notification.permission === "granted" && info.enabled && !info.subscriptions.some((x) => x.endpoint === sub.endpoint)) {
        await pushSubscribe(sub.toJSON());
      }
    })();
  }, [info.enabled, info.subscriptions]);

  const result = (r: { ok?: string; error?: string }) => {
    if (r.error) toast.show({ tone: "danger", title: "Notificações", message: r.error });
    else if (r.ok) toast.show({ tone: "success", title: r.ok });
  };

  const enable = () =>
    start(async () => {
      if (!info.publicKey) return;
      try {
        const perm = await Notification.requestPermission();
        setAsked(perm);
        if (perm !== "granted") {
          toast.show({ tone: "warning", title: "Permissão negada", message: "Libere as notificações do site nas configurações do navegador." });
          return;
        }
        setPushOff(false);
        const reg = await navigator.serviceWorker.register("/sw.js");
        await navigator.serviceWorker.ready;
        const old = await reg.pushManager.getSubscription();
        const sub = old ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(info.publicKey) }));
        setEndpoint(sub.endpoint);
        result(await pushSubscribe(sub.toJSON()));
      } catch {
        toast.show({ tone: "danger", title: "Notificações", message: "Este navegador não conseguiu ligar as notificações." });
      }
    });

  const disable = () =>
    start(async () => {
      setPushOff(true);
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      const ep = sub?.endpoint ?? endpoint;
      await sub?.unsubscribe().catch(() => undefined);
      setEndpoint(null);
      if (ep) result(await pushUnsubscribe(ep));
    });

  const test = () => start(async () => result(await pushTest()));

  const toggle = (key: PushEventKey, on: boolean) => {
    const next = EVENTS.map((e) => e.key).filter((k) => (k === key ? on : events.includes(k)));
    const before = events;
    setEvents(next);
    setAlertEvents(next);
    start(async () => {
      const r = await pushSetEvents(next);
      if (r.error) {
        setEvents(before);
        setAlertEvents(before);
        result(r);
      }
    });
  };

  const phoneHint = !info.enabled
    ? "As notificações não estão configuradas no servidor."
    : support === "ios-browser"
      ? "No iPhone, instale o painel na tela inicial (Compartilhar, Adicionar à Tela de Início), abra pelo ícone e ative aqui. Precisa do iOS 16.4 ou mais novo."
      : support === "unsupported"
        ? "Este navegador não aceita notificações. No celular, use o Chrome (Android) ou o app instalado."
        : permission === "denied" && !here
          ? "As notificações deste site estão bloqueadas no navegador. Libere nas configurações do site e tente de novo."
          : `Na barra de notificações deste aparelho, mesmo com o painel fechado.${total > 0 ? ` ${total} ${total === 1 ? "aparelho recebe" : "aparelhos recebem"} hoje.` : ""}`;

  return (
    <>
      <SectionHead title="Notificações" hint="Avisos das cargas, na tela do painel e no celular." />

      <SectionHead level={3} title="Onde receber" />
      <div className={s.switches}>
        <Switch
          end
          label="No painel"
          hint="Avisos na tela enquanto o painel está aberto. Vale só para este navegador."
          checked={panelOn}
          onChange={(e) => setPanelAlertsOn(e.target.checked)}
        />
      </div>
      <div className={s.rows}>
        <Row label="No celular" hint={phoneHint}>
          {info.enabled && support === "ok" && (
            <span className={s.inlineEnd}>
              <Badge tone={here ? "success" : "neutral"} icon={false}>
                {here ? "Ligadas aqui" : "Desligadas aqui"}
              </Badge>
              {here ? (
                <>
                  <Button size="sm" variant="secondary" icon="enviar" onClick={test} disabled={busy}>
                    Enviar teste
                  </Button>
                  <Button size="sm" variant="tertiary" onClick={disable} disabled={busy}>
                    Desligar
                  </Button>
                </>
              ) : (
                <Button size="sm" icon="notificacoes" onClick={enable} loading={busy} disabled={permission === "denied"}>
                  Ativar neste aparelho
                </Button>
              )}
            </span>
          )}
        </Row>
      </div>

      {info.enabled && (
        <>
          <SectionHead level={3} title="Avisar quando" hint="Vale para os avisos no painel e para as notificações de todos os seus aparelhos." />
          <div className={s.switches}>
            {EVENTS.map((e) => (
              <Switch key={e.key} end label={e.label} hint={e.hint} checked={events.includes(e.key)} onChange={(ev) => toggle(e.key, ev.target.checked)} />
            ))}
          </div>
        </>
      )}
    </>
  );
}
