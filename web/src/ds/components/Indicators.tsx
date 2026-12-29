import clsx from "clsx";
import { Shine } from "@animate-ui/react/primitives/effects/shine";
import type { ReactNode } from "react";
import { Icon, type IconName } from "../icons/Icon";
import s from "./Indicators.module.css";

export type Tone =
  "success" | "info" | "warning" | "danger" | "primary" | "neutral";

const TONE_ICON: Record<Tone, IconName> = {
  success: "check",
  info: "info",
  warning: "alerta",
  danger: "fechar",
  primary: "ponto",
  neutral: "ponto",
};

/** Estado sempre com ícone e texto, nunca só cor. icon={false} só quando o texto já basta (contagem). */
export function Badge({
  tone = "neutral",
  icon,
  children,
  className,
  title,
}: {
  tone?: Tone;
  icon?: IconName | false;
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span className={clsx(s.badge, s[tone], className)} title={title}>
      {icon !== false && <Icon name={icon ?? TONE_ICON[tone]} size={14} />}
      {children}
    </span>
  );
}

export type Presence = "online" | "offline" | "idle" | "error";
const PRESENCE: Record<Presence, { icon: IconName; text: string }> = {
  online: { icon: "sucesso", text: "Online" },
  offline: { icon: "ponto", text: "Offline" },
  idle: { icon: "aparencia", text: "Ocioso" },
  error: { icon: "erro", text: "Com erro" },
};

/** Situação de um aparelho: ícone colorido + título + detalhe opcional ("Falou há 12 s"). */
export function StatusIndicator({
  status,
  label,
  detail,
  compact,
  className,
}: {
  status: Presence;
  label?: ReactNode;
  detail?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  const p = PRESENCE[status];
  return (
    <span className={clsx(s.status, compact && s.statusCompact, className)}>
      <Icon name={p.icon} size={compact ? 16 : 18} className={s[status]} />
      <span className={s.statusText}>
        <span className={s.statusTitle}>{label ?? p.text}</span>
        {detail && <span className={s.statusSub}>{detail}</span>}
      </span>
    </span>
  );
}

const SEVERITY = ["", "Baixa", "Média", "Alta", "Crítica"];

/** Gravidade em 4 barras (a quantidade é a pista, não só a cor). Sem um nível válido (API antiga), barras apagadas. */
export function SeverityBars({
  level,
  label,
  className,
}: {
  level: 1 | 2 | 3 | 4;
  label?: string;
  className?: string;
}) {
  return (
    <span
      role="img"
      aria-label={label ?? (SEVERITY[level] ? `Gravidade ${SEVERITY[level].toLowerCase()}` : "Gravidade não informada")}
      className={clsx(s.bars, SEVERITY[level] && s[`lvl${level}`], className)}
    >
      <span />
      <span />
      <span />
      <span />
    </span>
  );
}

export function ProgressBar({
  value,
  max = 100,
  label,
  valueText,
  tone = "primary",
  className,
  ariaLabel,
  size = "md",
  shineKey,
}: {
  value: number;
  max?: number;
  label?: ReactNode;
  /** texto à direita; padrão: porcentagem */
  valueText?: ReactNode;
  tone?: "primary" | "success" | "warning" | "danger" | "info";
  className?: string;
  /** nome para o leitor de tela quando o rótulo visível fica fora da barra */
  ariaLabel?: string;
  /** sm: trilho de 6 px (dentro de linhas de detalhe, como o consumo de dados) */
  size?: "sm" | "md";
  /** com valor, um brilho passa pela barra (Shine do Animate UI) ao aparecer e sempre que o valor da chave muda */
  shineKey?: string | number;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const text = valueText ?? `${Math.round(pct)}%`;
  return (
    <div className={clsx(s.progress, className)}>
      {label != null && (
        <div className={s.progressHead}>
          <span>{label}</span>
          <span className={s.progressValue}>{text}</span>
        </div>
      )}
      <div
        className={clsx(s.track, size === "sm" && s.trackSm)}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={typeof text === "string" ? text : undefined}
        aria-label={
          ariaLabel ?? (typeof label === "string" ? label : undefined)
        }
      >
        {shineKey === undefined ? (
          <div
            className={clsx(s.fill, tone !== "primary" && s[tone])}
            style={{ width: `${pct}%` }}
          />
        ) : (
          <Shine
            key={shineKey}
            asChild
            color="#fff"
            opacity={0.55}
            duration={1200}
          >
            <div
              className={clsx(s.fill, tone !== "primary" && s[tone])}
              style={{ width: `${pct}%` }}
            />
          </Shine>
        )}
      </div>
    </div>
  );
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (
    (parts[0][0] ?? "") +
    (parts.length > 1 ? parts[parts.length - 1][0] : (parts[0][1] ?? ""))
  ).toUpperCase();
}

export function Avatar({
  name,
  size = "md",
  className,
}: {
  name: string;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <span
      className={clsx(s.avatar, size === "sm" && s.avatarSm, className)}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}
