"use client";

import { useState, type ReactNode } from "react";
import { Button, ConfirmDialog, DatePicker, Field, Segmented, TimeSelect } from "@/ds";
import { cancelReleaseSchedule, clearReleasePilot, discardKioskVersion, publishRelease } from "@/lib/actions";
import type { ReleaseChannel, ReleaseKind, Releases } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { useRun } from "../devices/[id]/DeviceForms";
import s from "./apps.module.css";

export type Schedule = Releases["schedules"][number];
export const WHO: Record<ReleaseChannel, string> = { pilot: "os pilotos", all: "todos" };

const local = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

/**
 * Publicar uma versão (app do kiosk ou leitor do SSW) para os pilotos ou para todos, agora ou numa data e hora.
 * Cada botão confirma antes. Nada recarrega um coletor com carga aberta: ele recebe quando a carga fecha.
 */
export function PublishControls({
  kind,
  refValue,
  label,
  showPilot,
  onDone,
  extra,
}: {
  kind: ReleaseKind;
  refValue: string;
  label: string;
  /** já está nos pilotos: só "para todos" */
  showPilot: boolean;
  onDone?: () => void;
  /** ação à esquerda na linha dos botões (ex.: Descartar) */
  extra?: ReactNode;
}) {
  const { run, busy } = useRun();
  const [when, setWhen] = useState<"now" | "later">("now");
  // hora em que o painel abriu: a referência de "no futuro" (o servidor confere de novo)
  const [now] = useState(() => Date.now());
  // daqui a uma hora, arredondado para a próxima meia hora (cabe na lista de horas)
  const [at, setAt] = useState(() => local(new Date(Math.ceil((now + 3600_000) / 1_800_000) * 1_800_000)));
  const atDate = new Date(at);
  const atOk = when === "now" || (!Number.isNaN(atDate.getTime()) && atDate.getTime() > now);
  const whenText = atOk && when === "later" ? atDate.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "";

  const button = (channel: ReleaseChannel, primary: boolean) => (
    <ConfirmDialog
      tone={channel === "all" ? "warning" : "info"}
      title={when === "later" ? `Agendar ${label} para ${WHO[channel]} em ${whenText}?` : `Publicar ${label} para ${WHO[channel]} agora?`}
      description={
        channel === "pilot"
          ? "Só os coletores marcados como piloto recebem esta versão. Os outros continuam na de todos."
          : "Todos os coletores recebem esta versão. Quem estiver com uma carga aberta recebe quando ela fechar."
      }
      confirmLabel={when === "later" ? "Agendar" : "Publicar"}
      onConfirm={async () => {
        const ok = await run(
          publishRelease,
          { kind, channel, ref: refValue, label, at: when === "later" ? atDate.toISOString() : "" },
          when === "later"
            ? { title: "Publicação agendada", message: `${label} para ${WHO[channel]} em ${whenText}.` }
            : { title: "Versão publicada", message: `${label} para ${WHO[channel]}. Os coletores recebem no próximo contato (e depois de fechar uma carga aberta).` },
        );
        if (ok) onDone?.();
      }}
      trigger={
        <Button variant={primary ? "primary" : "secondary"} disabled={busy || !atOk}>
          {when === "later" ? `Agendar para ${WHO[channel]}` : `Publicar para ${WHO[channel]}`}
        </Button>
      }
    />
  );

  return (
    <div className={s.publish}>
      <div className={s.publishWhen}>
        <Segmented
          label="Quando publicar"
          size="sm"
          value={when}
          onChange={setWhen}
          options={[
            { value: "now", label: "Agora" },
            { value: "later", label: "Agendar" },
          ]}
        />
        {when === "later" && (
          <div className={s.publishAt}>
            <Field label="Data" error={atOk ? undefined : "Escolha uma data e hora no futuro"}>
              <DatePicker value={at.slice(0, 10)} onChange={(d) => d && setAt(`${d}T${at.slice(11, 16)}`)} min={local(new Date(now)).slice(0, 10)} />
            </Field>
            <Field label="Hora">
              <TimeSelect value={at.slice(11, 16)} onChange={(t) => setAt(`${at.slice(0, 10)}T${t}`)} />
            </Field>
          </div>
        )}
      </div>
      <div className={s.publishButtons}>
        {extra && <span className={s.publishExtra}>{extra}</span>}
        {showPilot && button("pilot", false)}
        {button("all", !showPilot)}
      </div>
    </div>
  );
}

/** Agendamentos pendentes, com cancelar. */
export function ScheduleList({ items, label, canPublish }: { items: Schedule[]; label: (ref: string) => string; canPublish: boolean }) {
  const { run, busy } = useRun();
  if (!items.length) return null;
  return (
    <ul className={s.schedules}>
      {items.map((x) => (
        <li key={x.id}>
          <span className={s.scheduleText}>
            <strong className={s.mono}>{label(x.ref)}</strong> para {WHO[x.channel]} em {dateTime(x.runAt)}
            {x.createdBy ? <span className={s.muted}> · por {x.createdBy}</span> : null}
          </span>
          {canPublish && (
            <Button variant="tertiary" size="sm" disabled={busy} onClick={() => run(cancelReleaseSchedule, { id: x.id }, { title: "Agendamento cancelado" })}>
              Cancelar
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Encerrar o teste nos pilotos (voltam à versão de todos). */
export function ClearPilot({ kind }: { kind: ReleaseKind }) {
  const { run } = useRun();
  return (
    <ConfirmDialog
      tone="warning"
      title="Encerrar o teste nos pilotos?"
      description={
        kind === "kiosk"
          ? "Os pilotos deixam de receber a versão de teste. Quem já instalou fica nela até a versão de todos passar à frente (o Android não instala versão mais velha)."
          : "Os pilotos voltam ao leitor de todos no próximo contato (e depois de fechar uma carga aberta)."
      }
      confirmLabel="Encerrar teste"
      onConfirm={() => run(clearReleasePilot, { kind }, { title: "Teste encerrado", message: "Os pilotos voltaram à versão de todos." })}
      trigger={
        <Button variant="tertiary" size="sm" icon="fechar">
          Encerrar teste
        </Button>
      }
    />
  );
}

/** Descartar uma versão do kiosk que nunca foi publicada. */
export function DiscardVersion({ code, label, onDone }: { code: number; label: string; onDone?: () => void }) {
  const { run } = useRun();
  return (
    <ConfirmDialog
      title={`Descartar ${label}?`}
      description="O APK sai do servidor. Ela nunca chegou a nenhum coletor."
      confirmLabel="Descartar"
      onConfirm={async () => {
        if (await run(discardKioskVersion, { code: String(code) }, { title: "Versão descartada" })) onDone?.();
      }}
      trigger={
        <Button variant="tertiary" icon="lixeira" className={s.danger}>
          Descartar
        </Button>
      }
    />
  );
}
