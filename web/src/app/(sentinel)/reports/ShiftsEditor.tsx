"use client";

import { useState, useTransition } from "react";
import { Button, Field, Input, Modal, TimeSelect, useToast } from "@/ds";
import { saveShifts } from "@/lib/actions";
import type { ShiftDef } from "@/lib/api";
import s from "./reports.module.css";

const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};

/** "Ajustar turnos" (só administradores): de 1 a 4 turnos; cada um vai do início dele até o início do próximo. */
export function ShiftsEditor({ shifts }: { shifts: ShiftDef[] }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState(shifts);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const toast = useToast();

  const change = (o: boolean) => {
    if (o) {
      setRows(shifts);
      setError(null);
    }
    setOpen(o);
  };
  const save = () =>
    start(async () => {
      const clean = rows.map((r) => ({ name: r.name.trim(), start: r.start }));
      if (clean.some((r) => !r.name)) return setError("Dê um nome a cada turno.");
      if (new Set(clean.map((r) => r.start)).size !== clean.length) return setError("Dois turnos não podem começar na mesma hora.");
      const r = await saveShifts(clean);
      if (r.error) return setError(r.error);
      setOpen(false);
      toast.show({ tone: "success", title: r.ok ?? "Turnos salvos." });
    });
  const set = (i: number, patch: Partial<ShiftDef>) => setRows(rows.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <Modal
      open={open}
      onOpenChange={change}
      modalLock
      trigger={
        <Button variant="tertiary" size="sm">
          Ajustar turnos
        </Button>
      }
      title="Turnos da operação"
      description="Cada turno vai do horário de início até o início do próximo. A carga conta no turno em que começou."
      footer={
        <>
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Cancelar
          </Button>
          <Button onClick={save} loading={busy}>
            Salvar
          </Button>
        </>
      }
    >
      <div className={s.shiftForm}>
        {rows.map((r, i) => (
          <div key={i} className={s.shiftLine}>
            <Field label={`Nome do turno ${i + 1}`} hideLabel>
              <Input value={r.name} maxLength={20} placeholder="Nome" onChange={(e) => set(i, { name: e.target.value })} />
            </Field>
            <TimeSelect aria-label={`Início do turno ${i + 1}`} value={toTime(r.start)} onChange={(v) => set(i, { start: toMin(v) })} />
            <Button variant="tertiary" iconOnly icon="lixeira" label={`Remover turno ${r.name || i + 1}`} disabled={rows.length <= 1} onClick={() => setRows(rows.filter((_, j) => j !== i))} />
          </div>
        ))}
        {rows.length < 4 && (
          <Button variant="secondary" icon="mais" onClick={() => setRows([...rows, { name: "", start: 0 }])} className={s.addShift}>
            Adicionar turno
          </Button>
        )}
        {error && (
          <p role="alert" className={s.formError}>
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
