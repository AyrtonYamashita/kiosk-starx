import Link from "@/components/Link";

/** Páginas mostradas: a primeira, a última e duas de cada lado da atual; `null` = reticências. */
export function pageWindow(page: number, pages: number): (number | null)[] {
  const out: (number | null)[] = [];
  for (let n = 1; n <= pages; n++) {
    if (n === 1 || n === pages || Math.abs(n - page) <= 2) out.push(n);
    else if (out.at(-1) !== null) out.push(null);
  }
  return out;
}

/** Paginação por links (‹ 1 … 4 5 6 … 20 ›); no celular vira "‹ 5 / 20 ›". Some com uma página só. */
export function Pager({ page, pages, href }: { page: number; pages: number; href: (n: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav className="pager" aria-label="Páginas">
      {page > 1 ? (
        <Link href={href(page - 1)} className="button" aria-label="Página anterior">
          ‹
        </Link>
      ) : (
        <span className="button" aria-disabled="true">
          ‹
        </span>
      )}
      <span className="pager-of mono small">
        {page} / {pages}
      </span>
      {pageWindow(page, pages).map((n, i) =>
        n === null ? (
          <span key={`gap-${i}`} className="pager-gap pager-num muted">
            …
          </span>
        ) : (
          <Link key={n} href={href(n)} className={`button pager-num${n === page ? " current" : ""}`} aria-current={n === page ? "page" : undefined}>
            {n}
          </Link>
        ),
      )}
      {page < pages ? (
        <Link href={href(page + 1)} className="button" aria-label="Próxima página">
          ›
        </Link>
      ) : (
        <span className="button" aria-disabled="true">
          ›
        </span>
      )}
    </nav>
  );
}
