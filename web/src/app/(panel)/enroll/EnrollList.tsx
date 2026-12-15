"use client";

import Link from "@/components/Link";
import { useMemo, useState } from "react";
import { Ban, ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { Enrollment } from "@/lib/api";
import { revokeEnrollment } from "@/lib/actions";
import { ConfirmForm } from "@/components/ConfirmForm";
import { CopyButton } from "@/components/CopyButton";
import { EnrollStatus } from "@/components/EnrollStatus";
import { LabelSelect } from "@/components/LabelSelect";
import { TZ } from "@/lib/format";

type Filter = "all" | "active" | "expired" | "revoked";
const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });

/** "Códigos criados": chips por status (com contagem), busca por nome ou código e a tabela com copiar e revogar. */
export function EnrollList({ enrollments }: { enrollments: Enrollment[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const PER = 8;
  const counts = useMemo(
    () => ({
      all: enrollments.length,
      active: enrollments.filter((e) => e.status === "active").length,
      expired: enrollments.filter((e) => e.status === "expired" || e.status === "exhausted").length,
      revoked: enrollments.filter((e) => e.status === "revoked").length,
    }),
    [enrollments],
  );
  const list = enrollments.filter((e) => {
    if (filter === "active" && e.status !== "active") return false;
    if (filter === "expired" && e.status !== "expired" && e.status !== "exhausted") return false;
    if (filter === "revoked" && e.status !== "revoked") return false;
    const t = q.trim().toLowerCase();
    return !t || e.name.toLowerCase().includes(t) || e.code.toLowerCase().includes(t);
  });
  // 8 por página, como no canvas "Cadastro"
  const pages = Math.max(1, Math.ceil(list.length / PER));
  const pg = Math.min(page, pages);
  const shown = list.slice((pg - 1) * PER, pg * PER);
  const chips: [Filter, string][] = [
    ["all", "Todos"],
    ["active", "Ativos"],
    ["expired", "Expirados"],
    ["revoked", "Revogados"],
  ];

  return (
    <section className="stack enroll-list" style={{ gap: 16 }}>
      {/* celular: título da lista, "Status: Todos N", busca e cards (canvas "Mobile-cadastro-lista") */}
      <div className="enroll-m-head">
        <h2>Códigos criados</h2>
        <span>
          {enrollments.length} {enrollments.length === 1 ? "código" : "códigos"}
        </span>
      </div>
      <div className="cargas-mobile-bar enroll-m-bar">
        <LabelSelect
          label="Status"
          value={filter}
          options={chips.map(([k, label]) => ({ value: k, label, count: counts[k] }))}
          onChange={(v) => {
            setFilter(v as Filter);
            setPage(1);
          }}
        />
      </div>
      <label className="dev-search enroll-m-search">
        <Search size={18} strokeWidth={1.75} aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder="Buscar nome ou código"
          aria-label="Buscar nome ou código"
        />
      </label>
      <ul className="enroll-cards">
        {list.map((e) => (
          <li key={e.id}>
            <div className="enroll-card-top">
              <Link href={`/enroll/${e.id}`} className="enroll-card-name">
                {e.name}
              </Link>
              <EnrollStatus status={e.status} />
            </div>
            <div className="enroll-card-code">
              <span className="code-cell">
                <span className="enroll-code">{e.code}</span>
                <CopyButton text={e.code} label="Copiar código" />
              </span>
              {e.status === "active" && (
                <ConfirmForm
                  action={revokeEnrollment}
                  confirm={{ title: `Revogar o código "${e.name}"?`, message: "Aparelhos novos deixam de conseguir se cadastrar com ele. Os já cadastrados continuam.", confirmLabel: "Revogar", danger: true }}
                >
                  <input type="hidden" name="id" value={e.id} />
                  <button className="icon-btn" aria-label={`Revogar código ${e.code}`} title="Revogar">
                    <Ban size={18} strokeWidth={1.75} aria-hidden />
                  </button>
                </ConfirmForm>
              )}
            </div>
            <dl className="enroll-card-facts">
              <div>
                <dt>Usos</dt>
                <dd>
                  <strong>{e.uses}</strong>
                  <span className="muted"> / {e.maxUses ?? "∞"}</span>
                </dd>
              </div>
              <div>
                <dt>Validade</dt>
                <dd>{e.expiresAt ? day(e.expiresAt).replace(/\/\d{2}(\d{2})$/, "/$1") : "—"}</dd>
              </div>
              <div>
                <dt>Perfil</dt>
                <dd>{e.profileName ?? "—"}</dd>
              </div>
              <div>
                <dt>Tipo</dt>
                <dd>{e.kind === "phone" ? "Celular" : "Coletor"}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
      <div className="section-head enroll-list-head">
        <h2>Códigos criados</h2>
        <div className="enroll-filters">
          {chips.map(([k, label]) => (
            <button key={k} type="button" className={`chip${filter === k ? " on" : ""}`} aria-pressed={filter === k} onClick={() => {
                setFilter(k);
                setPage(1);
              }}>
              {label} <span className="chip-n">{counts[k]}</span>
            </button>
          ))}
          <label className="dev-search">
            <Search size={16} strokeWidth={1.75} aria-hidden />
            <input type="search" value={q} onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }} placeholder="Buscar nome ou código" aria-label="Buscar nome ou código" />
          </label>
        </div>
      </div>
      <div className="card list-card">
        <div className="table-wrap">
          <table className="gt enroll-gt" style={{ "--cols": "minmax(0,1.4fr) 210px 150px 110px minmax(0,1fr) 130px 52px", "--gap": "12px", "--row": "51px" } as React.CSSProperties}>
            <thead>
              <tr>
                <th>Nome</th>
                <th>Código</th>
                <th>Usos</th>
                <th>Validade</th>
                <th>Perfil</th>
                <th>Status</th>
                <th>
                  <span className="sr-only">Revogar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.length === 0 && (
                <tr>
                  <td colSpan={7} className="muted">
                    {enrollments.length === 0 ? "Nenhum código ainda." : "Nenhum código com esse filtro."}
                  </td>
                </tr>
              )}
              {shown.map((e) => (
                <tr key={e.id}>
                  <td>
                    <Link href={`/enroll/${e.id}`} className="enroll-name">
                      {e.name}
                    </Link>
                    {e.kind === "phone" && <span className="badge off enroll-kind">Celular</span>}
                  </td>
                  <td>
                    <span className="code-cell">
                      <span className="enroll-code">{e.code}</span>
                      <CopyButton text={e.code} label="Copiar código" />
                    </span>
                  </td>
                  <td>
                    <span className="uses">
                      {e.maxUses !== null && e.maxUses > 0 && (
                        <span className="uses-bar" aria-hidden>
                          <span style={{ width: `${Math.min(100, (e.uses / e.maxUses) * 100)}%` }} />
                        </span>
                      )}
                      <span className="uses-n">
                        <strong>{e.uses}</strong>
                        <span className="muted"> / {e.maxUses ?? "∞"}</span>
                      </span>
                    </span>
                  </td>
                  <td className="num">{e.expiresAt ? day(e.expiresAt) : "sem validade"}</td>
                  <td className="soft">{e.profileName ?? "—"}</td>
                  <td>
                    <EnrollStatus status={e.status} />
                  </td>
                  <td className="end">
                    {e.status === "active" && (
                      <ConfirmForm
                        action={revokeEnrollment}
                        confirm={{ title: `Revogar o código "${e.name}"?`, message: "Aparelhos novos deixam de conseguir se cadastrar com ele. Os já cadastrados continuam.", confirmLabel: "Revogar", danger: true }}
                      >
                        <input type="hidden" name="id" value={e.id} />
                        <button className="icon-btn" aria-label={`Revogar ${e.name}`} title="Revogar">
                          <Ban size={18} strokeWidth={1.75} aria-hidden />
                        </button>
                      </ConfirmForm>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="gt-foot gt-pager">
          <span>
            {list.length === 0 ? 0 : (pg - 1) * PER + 1} a {Math.min(pg * PER, list.length)} de {list.length} {list.length === 1 ? "código" : "códigos"}
          </span>
          <nav className="pager" aria-label="Páginas">
            <button type="button" className="button" aria-label="Página anterior" disabled={pg <= 1} aria-disabled={pg <= 1} onClick={() => setPage(pg - 1)}>
              <ChevronLeft size={18} strokeWidth={1.75} aria-hidden />
            </button>
            <span className="pager-label">
              Página {pg} de {pages}
            </span>
            <button type="button" className="button" aria-label="Próxima página" disabled={pg >= pages} aria-disabled={pg >= pages} onClick={() => setPage(pg + 1)}>
              <ChevronRight size={18} strokeWidth={1.75} aria-hidden />
            </button>
          </nav>
        </div>
      </div>
    </section>
  );
}
