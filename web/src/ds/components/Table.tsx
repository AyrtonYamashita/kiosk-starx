import Link from "next/link";
import clsx from "clsx";
import type { ComponentProps, ReactNode } from "react";
import { Icon } from "../icons/Icon";
import s from "./Table.module.css";

export type Density = "compact" | "default" | "comfortable";

/** Tabela com moldura (borda, sem sombra). Larga demais: rola na horizontal só dentro do bloco. */
export function Table({
  caption,
  density = "default",
  busy,
  className,
  frameClassName,
  children,
  ...rest
}: ComponentProps<"table"> & {
  /** título da tabela para leitor de tela (fica oculto) */
  caption?: string;
  density?: Density;
  busy?: boolean;
  frameClassName?: string;
}) {
  return (
    <div className={clsx(s.frame, frameClassName)}>
      <table
        className={clsx(
          s.table,
          density !== "default" && s[density],
          className,
        )}
        aria-busy={busy || undefined}
        {...rest}
      >
        {caption && (
          <caption className={clsx(s.caption, "sr-only")}>{caption}</caption>
        )}
        {children}
      </table>
    </div>
  );
}

type Align = {
  num?: boolean;
  mono?: boolean;
  strong?: boolean;
  muted?: boolean;
  truncate?: boolean;
  shrink?: boolean;
};
const align = ({ num, mono, strong, muted, truncate, shrink }: Align) =>
  clsx(
    num && s.num,
    mono && s.mono,
    strong && s.strong,
    muted && s.muted,
    truncate && s.truncate,
    shrink && s.shrink,
  );

export type SortDir = "asc" | "desc";

/**
 * Cabeçalho de coluna. Ordenável: passe sort (direção atual ou null) e onSort ou sortHref.
 * O th recebe aria-sort; o botão diz a próxima ação.
 */
export function Th({
  sort,
  onSort,
  sortHref,
  num,
  shrink,
  className,
  children,
  ...rest
}: Omit<ComponentProps<"th">, "onClick"> &
  Pick<Align, "num" | "shrink"> & {
    sort?: SortDir | null;
    onSort?: () => void;
    sortHref?: string;
  }) {
  const sortable = sort !== undefined && (onSort || sortHref);
  const icon =
    sort === "asc" ? "seta-cima" : sort === "desc" ? "seta-baixo" : "ordenar";
  const inner = sortable ? (
    sortHref ? (
      <Link
        href={sortHref}
        className={clsx(s.sort, sort && s.sortActive)}
        scroll={false}
      >
        {children}
        <Icon name={icon} size={14} />
      </Link>
    ) : (
      <button
        type="button"
        className={clsx(s.sort, sort && s.sortActive)}
        onClick={onSort}
      >
        {children}
        <Icon name={icon} size={14} />
      </button>
    )
  ) : (
    children
  );
  return (
    <th
      scope="col"
      aria-sort={
        sortable
          ? sort === "asc"
            ? "ascending"
            : sort === "desc"
              ? "descending"
              : "none"
          : undefined
      }
      className={clsx(s.th, align({ num, shrink }), className)}
      {...rest}
    >
      {inner}
    </th>
  );
}

export function Tr({
  selected,
  interactive,
  className,
  ...rest
}: ComponentProps<"tr"> & { selected?: boolean; interactive?: boolean }) {
  return (
    <tr
      className={clsx(
        s.tr,
        interactive && s.interactive,
        selected && s.selected,
        className,
      )}
      aria-selected={selected || undefined}
      {...rest}
    />
  );
}

export function Td({
  num,
  mono,
  strong,
  muted,
  truncate,
  shrink,
  className,
  ...rest
}: ComponentProps<"td"> & Align) {
  return (
    <td
      className={clsx(
        s.td,
        align({ num, mono, strong, muted, truncate, shrink }),
        className,
      )}
      {...rest}
    />
  );
}

/** Link da linha: cobre a linha inteira (use em uma célula por linha, com interactive no Tr). */
export function RowLink({ className, ...rest }: ComponentProps<typeof Link>) {
  return <Link className={clsx(s.rowLink, className)} {...rest} />;
}

function pageList(page: number, total: number): (number | "gap")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const out: (number | "gap")[] = [1];
  const from = Math.max(2, page - 1);
  const to = Math.min(total - 1, page + 1);
  if (from > 2) out.push("gap");
  for (let p = from; p <= to; p++) out.push(p);
  if (to < total - 1) out.push("gap");
  out.push(total);
  return out;
}

/**
 * Paginação: "1 a 25 de 132" e páginas. Navega por link (href) para manter a página no endereço.
 */
export function Pagination({
  page,
  pageSize,
  total,
  href,
  onPage,
  label = "Paginação",
  className,
}: {
  page: number;
  pageSize: number;
  total: number;
  /** páginas como links (estado no endereço) */
  href?: (page: number) => string;
  /** ou páginas como botões (estado na tela, como filtros que não vão para o endereço) */
  onPage?: (page: number) => void;
  label?: string;
  className?: string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  const fmt = (n: number) => n.toLocaleString("pt-BR");
  const go = (
    to: number,
    props: {
      className: string;
      "aria-label": string;
      "aria-current"?: "page";
      title?: string;
    },
    children: ReactNode,
  ) =>
    href ? (
      <Link key={to} href={href(to)} scroll={false} {...props}>
        {children}
      </Link>
    ) : (
      <button key={to} type="button" onClick={() => onPage?.(to)} {...props}>
        {children}
      </button>
    );
  const arrow = (to: number, dir: "prev" | "next") => {
    const disabled = to < 1 || to > pages;
    const name = dir === "prev" ? "Página anterior" : "Próxima página";
    const icon = dir === "prev" ? "seta-esquerda" : "seta-direita";
    return disabled ? (
      <span
        className={clsx(s.page, s.arrow)}
        aria-disabled="true"
        aria-label={name}
        role="link"
      >
        <Icon name={icon} size={16} />
      </span>
    ) : (
      go(
        to,
        { className: clsx(s.page, s.arrow), "aria-label": name, title: name },
        <Icon name={icon} size={16} />,
      )
    );
  };
  return (
    <div className={clsx(s.pagination, className)}>
      <span className={s.range}>
        {fmt(first)} a {fmt(last)} de {fmt(total)}
      </span>
      {pages > 1 && (
        <nav aria-label={label} className={s.pages}>
          {arrow(page - 1, "prev")}
          {pageList(page, pages).map((p, i) =>
            p === "gap" ? (
              <span key={`g${i}`} className={s.gap} aria-hidden="true">
                …
              </span>
            ) : (
              go(
                p,
                {
                  className: s.page,
                  "aria-current": p === page ? "page" : undefined,
                  "aria-label": `Página ${p}`,
                },
                p,
              )
            ),
          )}
          {arrow(page + 1, "next")}
        </nav>
      )}
    </div>
  );
}
