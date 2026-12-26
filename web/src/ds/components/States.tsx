import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";
import { Icon, type IconName } from "../icons/Icon";
import s from "./States.module.css";

/** Bloco cinza de carregamento. Quem envolve a lista leva aria-busy. */
export function Skeleton({
  width = "100%",
  height = 12,
  className,
  style,
}: {
  width?: number | string;
  height?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span
      className={clsx(s.skeleton, className)}
      style={{ width, height, ...style }}
      aria-hidden="true"
    />
  );
}

const WIDTHS = ["70%", "55%", "50%", "80%", "60%", "45%", "65%"];

/** Esqueleto de tabela: mesma moldura da tabela, linhas de 44 px. */
export function TableSkeleton({
  rows = 5,
  columns = 4,
  label = "Carregando",
  className,
}: {
  rows?: number;
  columns?: number;
  label?: string;
  className?: string;
}) {
  const grid = { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` };
  return (
    <div
      className={clsx(s.skFrame, className)}
      aria-busy="true"
      role="status"
      aria-label={label}
    >
      <div className={s.skHead} />
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className={s.skRow} style={grid}>
          {Array.from({ length: columns }, (_, c) => (
            <Skeleton key={c} width={WIDTHS[(r + c) % WIDTHS.length]} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Vazio: ícone, título, texto e ação. center: no meio de uma área grande (página sem itens). */
export function EmptyState({
  icon = "buscar",
  title,
  children,
  action,
  center,
  className,
}: {
  icon?: IconName;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  center?: boolean;
  className?: string;
}) {
  return (
    <div className={clsx(s.empty, center && s.emptyCenter, className)}>
      <span className={s.emptyIcon} aria-hidden="true">
        <Icon name={icon} size={22} />
      </span>
      <div className={s.emptyBody}>
        <div className={s.emptyTitle}>{title}</div>
        {children && <div className={s.emptyText}>{children}</div>}
      </div>
      {action}
    </div>
  );
}

/** Erro: mensagem, código e "Tentar de novo". role=alert. */
export function ErrorState({
  title,
  children,
  code,
  action,
  className,
}: {
  title: ReactNode;
  children?: ReactNode;
  code?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx(s.error, className)} role="alert">
      <Icon name="erro" size={20} />
      <div className={s.errorText}>
        <b>{title}</b> {children}
        {code && (
          <>
            {" "}
            Código <span className={s.code}>{code}</span>
          </>
        )}
      </div>
      {action}
    </div>
  );
}

/** Sem conexão: faixa âmbar com o horário dos dados e "Tentar agora". */
export function OfflineBanner({
  title = "Sem conexão com o servidor",
  children,
  action,
  className,
}: {
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx(s.offline, className)} role="status">
      <Icon name="alerta" size={20} />
      <div className={s.offlineText}>
        <span className={s.offlineTitle}>{title}</span>
        {children && <span className={s.offlineSub}>{children}</span>}
      </div>
      {action}
    </div>
  );
}
