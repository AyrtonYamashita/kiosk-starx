"use client";

import { useRef, useState, useTransition } from "react";
import { Button, ConfirmDialog, Icon, Input, Switch, useToast } from "@/ds";
import {
  deleteDevice,
  renameDevice,
  setPilot,
  type FormState,
} from "@/lib/actions";
import s from "./device.module.css";

type Action = (state: FormState, form: FormData) => Promise<FormState>;

/**
 * Chama uma ação do servidor com os campos dados e mostra o resultado num aviso. A mensagem de sucesso da ação vira
 * o título ("Número: ..."), a não ser que `ok` dê outro texto. Devolve true quando deu certo.
 */
export function useRun() {
  const toast = useToast();
  const [busy, start] = useTransition();
  const run = (
    action: Action,
    fields: Record<string, string | string[]> | FormData,
    ok?: { title: string; message?: string },
  ) =>
    new Promise<boolean>((resolve) =>
      start(async () => {
        let form = fields as FormData;
        if (!(fields instanceof FormData)) {
          form = new FormData();
          for (const [k, v] of Object.entries(fields))
            for (const x of Array.isArray(v) ? v : [v]) form.append(k, x);
        }
        const r = await action(undefined, form);
        if (r?.error) {
          toast.show({
            tone: "danger",
            title: "Não foi possível salvar",
            message: r.error,
          });
          resolve(false);
          return;
        }
        toast.show({
          tone: "success",
          title: ok?.title ?? r?.ok ?? "Salvo",
          message: ok?.message,
        });
        resolve(true);
      }),
    );
  return { run, busy };
}

/**
 * Nome do aparelho no cabeçalho: clique para editar. Enter ou clicar fora salva, Esc desiste. Em branco, volta ao
 * nome padrão do cadastro. É o nome usado no painel todo.
 */
export function EditableName({
  id,
  name,
  fallback,
}: {
  id: string;
  name: string;
  fallback: string;
}) {
  const { run, busy } = useRun();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(name);
  const cancelled = useRef(false);
  if (!editing)
    return (
      <h1 className={s.name}>
        <button
          type="button"
          className={s.nameBtn}
          title="Renomear"
          onClick={() => setEditing(true)}
        >
          <span className={s.nameText}>{busy ? saving : name}</span>
          <Icon name="editar" size={16} className={s.namePen} />
        </button>
      </h1>
    );
  const finish = (input: HTMLInputElement) => {
    setEditing(false);
    if (cancelled.current) return;
    const next = input.value.trim();
    if ((next || fallback) === name) return;
    setSaving(next || fallback);
    void run(
      renameDevice,
      { id, name: next },
      {
        title: "Nome salvo",
        message: `O aparelho agora se chama ${next || fallback}.`,
      },
    );
  };
  return (
    <div className={s.nameEdit}>
      <Input
        aria-label="Nome do aparelho"
        defaultValue={name === fallback ? "" : name}
        placeholder={fallback}
        maxLength={80}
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
        onBlur={(e) => finish(e.currentTarget)}
      />
      <span className={s.nameHint}>
        Enter salva, Esc cancela. Em branco fica {fallback}.
      </span>
    </div>
  );
}

/**
 * Coletor piloto (aba Comandos): interruptor de dois estados. Ligado, o coletor recebe antes as versões publicadas para
 * os pilotos (app e leitor do SSW); desligado, volta à versão de todos no próximo contato.
 */
export function PilotSwitch({ id, pilot }: { id: string; pilot: boolean }) {
  const { run, busy } = useRun();
  const [on, setOn] = useState(pilot);
  return (
    <Switch
      end
      label="Coletor piloto"
      hint={
        on
          ? "Recebe antes as versões publicadas para os pilotos. Ao desligar, fica na versão atual até a de todos passar à frente: o Android não volta versão."
          : "Ligue para receber antes as versões publicadas para os pilotos (app e leitor do SSW)."
      }
      checked={on}
      disabled={busy}
      onChange={async (e) => {
        const next = e.target.checked;
        setOn(next);
        const ok = await run(
          setPilot,
          { id, pilot: next ? "1" : "0" },
          { title: next ? "Agora é piloto" : "Saiu dos pilotos" },
        );
        if (!ok) setOn(!next);
      }}
    />
  );
}

/** Remove o aparelho do painel (o kiosk do aparelho continua). Volta para a lista. */
export function DeleteDevice({ id, name }: { id: string; name: string }) {
  const toast = useToast();
  return (
    <ConfirmDialog
      title={`Remover ${name} do painel?`}
      description="O aparelho continua com o kiosk, mas para de aparecer aqui até ser cadastrado de novo."
      confirmLabel="Remover do painel"
      onConfirm={async () => {
        const form = new FormData();
        form.append("id", id);
        try {
          await deleteDevice(form);
        } catch (e) {
          // o redirect para a lista chega como exceção do Next: deixa seguir
          if (
            e &&
            typeof e === "object" &&
            "digest" in e &&
            String((e as { digest: unknown }).digest).startsWith(
              "NEXT_REDIRECT",
            )
          )
            throw e;
          toast.show({
            tone: "danger",
            title: "Não foi possível remover",
            message: e instanceof Error ? e.message : undefined,
          });
          throw e;
        }
      }}
      trigger={
        <Button variant="tertiary" icon="lixeira" className={s.dangerLink}>
          Remover do painel
        </Button>
      }
    />
  );
}
