import Link from "next/link";
import clsx from "clsx";
import type { ComponentProps, ReactNode } from "react";
import s from "./Card.module.css";

/** Card com borda (sem sombra: só o que flutua tem sombra). */
export function Card({
  raised,
  padding = "md",
  title,
  subtitle,
  actions,
  className,
  children,
  ...rest
}: Omit<ComponentProps<"section">, "title"> & {
  raised?: boolean;
  padding?: "none" | "md" | "lg";
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section
      className={clsx(
        s.card,
        raised && s.raised,
        padding === "md" && s.pad,
        padding === "lg" && s.padLg,
        className,
      )}
      {...rest}
    >
      {(title || actions) && (
        <header className={s.head}>
          <div>
            {title && <h2 className={s.title}>{title}</h2>}
            {subtitle && <div className={s.subtitle}>{subtitle}</div>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}

type KpiProps = {
  label: ReactNode;
  value: ReactNode;
  foot?: ReactNode;
  selected?: boolean;
  className?: string;
};

function KpiBody({ label, value, foot }: KpiProps) {
  return (
    <>
      <span className={s.kpiLabel}>{label}</span>
      <span className={s.kpiValue}>{value}</span>
      {foot && <span className={s.kpiFoot}>{foot}</span>}
    </>
  );
}

/** Indicador: rótulo, número tabular e rodapé (badge de variação). Com href ou onClick vira filtro clicável. */
export function KpiCard({
  href,
  onClick,
  ...p
}: KpiProps & { href?: string; onClick?: () => void }) {
  const cls = clsx(s.kpi, p.selected && s.kpiSelected, p.className);
  if (href) {
    return (
      <Link
        href={href}
        className={cls}
        aria-current={p.selected ? "true" : undefined}
      >
        <KpiBody {...p} />
      </Link>
    );
  }
  if (onClick) {
    return (
      <button
        type="button"
        className={cls}
        onClick={onClick}
        aria-pressed={p.selected}
      >
        <KpiBody {...p} />
      </button>
    );
  }
  return (
    <div className={cls}>
      <KpiBody {...p} />
    </div>
  );
}

/** Lista de detalhes em seções (rótulo à esquerda, valor à direita), como a ficha do aparelho. */
export function DetailSection({
  title,
  children,
  className,
  ...rest
}: Omit<ComponentProps<"div">, "title"> & {
  title?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={clsx(s.section, className)} {...rest}>
      {title && <span className={s.sectionTitle}>{title}</span>}
      <dl className={s.list}>{children}</dl>
    </div>
  );
}

/** Linha rótulo e valor. below: algo na largura toda embaixo (como a barra de consumo). */
export function DetailRow({
  label,
  mono,
  children,
  below,
  className,
}: {
  label: ReactNode;
  mono?: boolean;
  children: ReactNode;
  below?: ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx(s.row, below != null && s.rowWrap, className)}>
      <dt className={s.rowLabel}>{label}</dt>
      <dd className={clsx(s.rowValue, mono && s.rowMono)}>{children}</dd>
      {below != null && <dd className={s.rowBelow}>{below}</dd>}
    </div>
  );
}
