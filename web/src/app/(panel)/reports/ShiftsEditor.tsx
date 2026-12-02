"use client";

import { useRef, useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useToast } from "@/components/Toasts";
import { saveShifts } from "@/lib/actions";
import type { ShiftDef } from "@/lib/api";

const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};

/** "Ajustar turnos" (só administradores): de 1 a 4 turnos; cada um vai do início dele até o início do próximo. */
export function ShiftsEditor({ shifts }: { shifts: ShiftDef[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState(shifts);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const toast = useToast();

  const open = () => {
    setRows(shifts);
    setError(null);
    ref.current?.showModal();
  };
  const save = () =>
    start(async () => {
      const clean = rows.map((r) => ({ name: r.name.trim(), start: r.start }));
      if (clean.some((r) => !r.name)) return setError("Dê um nome a cada turno.");
      if (new Set(clean.map((r) => r.start)).size !== clean.length) return setError("Dois turnos não podem começar na mesma hora.");
      const r = await saveShifts(clean);
      if (r.error) return setError(r.error);
      ref.current?.close();
      toast({ tone: "ok", title: r.ok ?? "Turnos salvos." });
    });

  return (
    <>
      <button type="button" className="link-button" onClick={open}>
        Ajustar turnos
      </button>
      <dialog ref={ref} className="confirm-dialog rp-shifts-dialog" aria-labelledby="rp-shifts-title">
        <div className="confirm-box">
        <h2 id="rp-shifts-title">Turnos da operação</h2>
        <p className="muted small">Cada turno vai do horário de início até o início do próximo. A carga conta no turno em que começou.</p>
        <div className="rp-shift-form">
          {rows.map((r, i) => (
            <div key={i} className="rp-shift-line">
              <input aria-label={`Nome do turno ${i + 1}`} value={r.name} maxLength={20} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <input
                type="time"
                aria-label={`Início do turno ${i + 1}`}
                value={toTime(r.start)}
                onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, start: toMin(e.target.value) } : x)))}
              />
              <button type="button" className="icon-button" aria-label={`Remover turno ${r.name || i + 1}`} disabled={rows.length <= 1} onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                <Trash2 size={18} strokeWidth={1.75} aria-hidden />
              </button>
            </div>
          ))}
          {rows.length < 4 && (
            <button type="button" onClick={() => setRows([...rows, { name: "", start: 0 }])}>
              <Plus size={18} strokeWidth={1.75} aria-hidden /> Adicionar turno
            </button>
          )}
        </div>
        {error && <div className="alert error">{error}</div>}
        <div className="row rp-dialog-actions">
          <button type="button" onClick={() => ref.current?.close()}>
            Cancelar
          </button>
          <button type="button" className="primary" onClick={save} disabled={busy}>
            {busy ? "Salvando…" : "Salvar"}
          </button>
        </div>
        </div>
      </dialog>
    </>
  );
}
