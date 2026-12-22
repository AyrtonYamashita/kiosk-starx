"use client";

import { useActionToast } from "@/components/Toasts";
import { useActionState, useRef, useState } from "react";
import { PencilLine } from "lucide-react";
import Link from "@/components/Link";
import { deleteDevice, renameDevice, setAssignee, setDeviceKind, setPhoneNumber, setPilot } from "@/lib/actions";
import { useConfirm } from "@/components/ConfirmDialog";

/**
 * Nome do coletor no topo da página: clique para editar. Enter ou clicar fora salva, Esc desiste. Em branco, volta ao
 * nome padrão gerado no cadastro. É o nome usado no painel todo (lista, avisos, acompanhamento).
 */
export function EditableName({ id, name, fallback }: { id: string; name: string; fallback: string }) {
  const [state, action, pending] = useActionState(renameDevice, undefined);
  useActionToast(state);
  const [editing, setEditing] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const cancelled = useRef(false);
  // enquanto salva, já mostra o nome novo (o da página só chega depois do refresh)
  const [saving, setSaving] = useState(name);

  if (!editing)
    return (
      <div className="device-name-wrap">
        <h1 className="device-name">
          <button type="button" className="device-name-btn" title="Clique para renomear" onClick={() => setEditing(true)}>
            {pending ? saving : name}
            <PencilLine size={13} className="device-name-pen" aria-hidden />
          </button>
        </h1>
        {pending && <span className="muted small">salvando…</span>}
        {state?.error && <span className="alert error small">{state.error}</span>}
      </div>
    );

  const finish = () => {
    setEditing(false);
    const input = formRef.current?.elements.namedItem("name") as HTMLInputElement | null;
    if (cancelled.current || !input) return;
    const next = input.value.trim();
    // sem mudança: não manda nada
    if ((next || fallback) === name) return;
    setSaving(next || fallback);
    formRef.current?.requestSubmit();
  };

  return (
    <form
      ref={formRef}
      action={action}
      className="device-name-form"
      onSubmit={() => {
        cancelled.current = false;
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input
        name="name"
        className="device-name-input"
        defaultValue={name === fallback ? "" : name}
        placeholder={fallback}
        maxLength={80}
        aria-label="Nome do coletor"
        autoFocus
        onFocus={(e) => {
          cancelled.current = false;
          e.currentTarget.select();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          } else if (e.key === "Escape") {
            cancelled.current = true;
            e.currentTarget.blur();
          }
        }}
        onBlur={finish}
      />
      <span className="muted small">Enter salva · Esc cancela · em branco fica {fallback}</span>
    </form>
  );
}

/**
 * Coletor piloto: recebe antes dos outros as versões novas do app do kiosk e do leitor do SSW que forem publicadas
 * "para os pilotos" (página Apps). Os demais continuam na versão de todos até ela ser publicada para todos.
 */
export function PilotToggle({ id, pilot }: { id: string; pilot: boolean }) {
  const ask = useConfirm();
  const [state, action, pending] = useActionState(setPilot, undefined);
  useActionToast(state);
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="row">
        <strong className="small">Piloto</strong>
        <span className={`badge ${pilot ? "blue" : "off"}`}>
          <span className="dot" /> {pilot ? "piloto" : "segue a versão de todos"}
        </span>
        <span className="spacer" />
        <form
          action={action}
          onSubmit={(e) =>
            ask.submit(e, {
              title: pilot ? "Tirar este coletor dos pilotos?" : "Marcar este coletor como piloto?",
              message: pilot
                ? "Ele volta para a versão de todos no próximo contato (se estava numa versão de teste do app, fica nela até a de todos passar à frente: o Android não rebaixa)."
                : "Ele passa a receber as versões publicadas para os pilotos (app do kiosk e leitor do SSW) antes dos outros coletores.",
              confirmLabel: pilot ? "Tirar dos pilotos" : "Marcar como piloto",
            })
          }
        >
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="pilot" value={pilot ? "0" : "1"} />
          <button disabled={pending} className={pilot ? undefined : "primary"}>
            {pilot ? "Tirar dos pilotos" : "Marcar como piloto"}
          </button>
        </form>
      </div>
      <span className="muted small">
        Piloto recebe primeiro as versões novas publicadas para os pilotos em <Link href="/apps">Apps</Link>; os outros só quando a versão for publicada para todos.
      </span>
      {state?.error && <span className="alert error">{state.error}</span>}
    </div>
  );
}

export function DeleteDevice({ id, name }: { id: string; name: string }) {
  const ask = useConfirm();
  return (
    <form
      action={deleteDevice}
      onSubmit={(e) =>
        ask.submit(e, {
          title: `Remover "${name}" do painel?`,
          message: "O aparelho continua com o kiosk, mas para de aparecer aqui até ser cadastrado de novo.",
          confirmLabel: "Remover",
          danger: true,
        })
      }
      className="row"
    >
      <input type="hidden" name="id" value={id} />
      <button className="danger">Remover do painel</button>
      <span className="muted small">O kiosk do aparelho não é afetado.</span>
    </form>
  );
}

/**
 * Tipo do aparelho: coletor (lê o SSW, aparece no Acompanhamento) ou celular (só gestão do aparelho). Trocar pede
 * confirmação, porque liga ou desliga a leitura do SSW no próximo contato.
 */
export function KindSelect({ id, kind }: { id: string; kind: "collector" | "phone" }) {
  const ask = useConfirm();
  const [state, action, pending] = useActionState(setDeviceKind, undefined);
  useActionToast(state);
  const next = kind === "phone" ? "collector" : "phone";
  return (
    <form
      action={action}
      className="row device-inline-form"
      onSubmit={(e) =>
        ask.submit(e, {
          title: next === "phone" ? "Transformar em celular?" : "Transformar em coletor?",
          message:
            next === "phone"
              ? "A leitura do SSW desliga no próximo contato e o aparelho sai do Acompanhamento e passa para a aba Celulares. O histórico de cargas continua guardado."
              : "A leitura do SSW liga no próximo contato e o aparelho passa a aparecer no Acompanhamento e na aba Coletores.",
          confirmLabel: next === "phone" ? "Virar celular" : "Virar coletor",
        })
      }
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="kind" value={next} />
      <span>{kind === "phone" ? "Celular" : "Coletor"}</span>
      <button className="link-button" disabled={pending}>
        {pending ? "mudando…" : next === "phone" ? "mudar para celular" : "mudar para coletor"}
      </button>
      {state?.error && <span className="alert error small">{state.error}</span>}
    </form>
  );
}

/** Responsável pelo celular (atribuído no painel): texto livre, como nome e matrícula. Em branco = ninguém. */
export function AssigneeField({ id, assignee, assignedAt }: { id: string; assignee: string | null; assignedAt: string | null }) {
  const [state, action, pending] = useActionState(setAssignee, undefined);
  useActionToast(state);
  const [value, setValue] = useState(assignee ?? "");
  const changed = value.trim() !== (assignee ?? "");
  return (
    <form action={action} className="device-assignee">
      <input type="hidden" name="id" value={id} />
      <div className="row device-inline-form">
        <input
          name="assignee"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={80}
          placeholder="Nome ou matrícula"
          aria-label="Responsável pelo aparelho"
        />
        {changed && (
          <button className="primary" disabled={pending}>
            {pending ? "Salvando…" : "Salvar"}
          </button>
        )}
      </div>
      {assignee && assignedAt && !changed && (
        <span className="muted small" suppressHydrationWarning>
          desde {new Date(assignedAt).toLocaleDateString("pt-BR")}
        </span>
      )}
      {state?.error && <span className="alert error small">{state.error}</span>}
    </form>
  );
}

/**
 * Número do chip. Se o chip traz o número, ele aparece (lido pelo app, 0.5.11+). Muitos chips não trazem: aí dá para
 * digitar aqui (vale só no painel). Vazio = sem número.
 */
export function PhoneNumberField({ id, simNumber, phoneNumber }: { id: string; simNumber: string | null; phoneNumber: string | null }) {
  const [state, action, pending] = useActionState(setPhoneNumber, undefined);
  useActionToast(state);
  const [value, setValue] = useState(phoneNumber ?? "");
  const changed = value.trim() !== (phoneNumber ?? "");
  if (simNumber && !phoneNumber) return <span className="mono">{simNumber}</span>;
  return (
    <form action={action} className="device-assignee">
      <input type="hidden" name="id" value={id} />
      <div className="row device-inline-form">
        <input
          name="phoneNumber"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={32}
          inputMode="tel"
          placeholder={simNumber ?? "O chip não informa: digite"}
          aria-label="Número do chip"
        />
        {changed && (
          <button className="primary" disabled={pending}>
            {pending ? "Salvando…" : "Salvar"}
          </button>
        )}
      </div>
      {state?.error && <span className="alert error small">{state.error}</span>}
    </form>
  );
}
