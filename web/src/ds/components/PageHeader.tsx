import clsx from "clsx";
import type { ReactNode } from "react";
import s from "./PageHeader.module.css";

/**
 * Cabeçalho de página (Nav-Hierarquia): h1 com um extra ao lado (legenda), subtítulo e ações à direita.
 * No celular o título fica na barra de 56 px; as ações do desktop somem e entram as de ícone (mobileActions).
 */
export function PageHeader({
  title,
  after,
  subtitle,
  actions,
  mobileActions,
  className,
}: {
  title: ReactNode;
  /** ao lado do título (ex.: botão da legenda) */
  after?: ReactNode;
  subtitle?: ReactNode;
  /** botões do desktop e tablet */
  actions?: ReactNode;
  /** botões de ícone do celular */
  mobileActions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={clsx(s.header, className)}>
      <div className={s.text}>
        <div className={s.titleRow}>
          <h1 className={s.title}>{title}</h1>
          {after}
        </div>
        {subtitle && <p className={s.subtitle}>{subtitle}</p>}
      </div>
      {actions && <div className={s.actions}>{actions}</div>}
      {mobileActions && <div className={s.mobileActions}>{mobileActions}</div>}
    </header>
  );
}
