import { CircleCheck, CircleSlash, CircleX, Clock } from "lucide-react";

/** Situação do código de cadastro com ícone e texto (Ativo, Expirado, Esgotado, Revogado). */
export function EnrollStatus({ status }: { status: "active" | "expired" | "exhausted" | "revoked" }) {
  if (status === "active")
    return (
      <span className="state good">
        <CircleCheck size={16} strokeWidth={2} aria-hidden /> Ativo
      </span>
    );
  if (status === "revoked")
    return (
      <span className="state bad">
        <CircleX size={16} strokeWidth={2} aria-hidden /> Revogado
      </span>
    );
  if (status === "exhausted")
    return (
      <span className="state off">
        <CircleSlash size={16} strokeWidth={2} aria-hidden /> Esgotado
      </span>
    );
  return (
    <span className="state off">
      <Clock size={16} strokeWidth={2} aria-hidden /> Expirado
    </span>
  );
}
