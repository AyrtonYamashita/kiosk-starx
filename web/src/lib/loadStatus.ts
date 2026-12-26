import type { IconName, Tone } from "@/ds";
import { endLabel } from "./opsFormat";

export type LoadBar = "info" | "success" | "warning" | "danger";

/** Situação de uma carga com ícone e texto (a forma muda com o estado, não só a cor) e a cor da barra de volumes. */
export function loadStatus(o: { endedAt: string | null; endReason: string | null; endDetail?: string | null; readQty: number; totalQty: number }): {
  label: string;
  tone: Tone;
  icon: IconName;
  bar: LoadBar;
} {
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  if (!o.endedAt) return { label: "Em andamento", tone: "info", icon: "info", bar: "info" };
  if (o.endReason === "concluded" && o.readQty >= o.totalQty) return { label: "Concluída", tone: "success", icon: "check", bar: "success" };
  if (o.endReason === "concluded") return { label: "Com divergência", tone: "warning", icon: "alerta", bar: "warning" };
  const label = cap(endLabel(o.endReason, o.endDetail));
  if (o.endReason === "signal_lost" || o.endReason === "left") return { label, tone: "warning", icon: "alerta", bar: "warning" };
  if (o.endReason === "replaced") return { label, tone: "neutral", icon: "sincronizar", bar: "warning" };
  return { label, tone: "danger", icon: "fechar", bar: "danger" };
}
