"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, CircleX, Info, Search } from "lucide-react";
import { TriangleAlert } from "@/components/animate-ui/icons/triangle-alert";

export type AuditRow = { id: string; when: string; event: string; account: string; ip: string; detail: string; sev: "info" | "warn" | "critical" };

const PAGE = 8;
const SEV: Record<AuditRow["sev"], string> = { info: "Info", warn: "Aviso", critical: "Crítico" };

function Sev({ s }: { s: AuditRow["sev"] }) {
  if (s === "critical")
    return (
      <span className="state bad">
        <CircleX size={16} strokeWidth={2} aria-hidden /> Crítico
      </span>
    );
  if (s === "warn")
    return (
      <span className="state warn">
        <TriangleAlert size={16} strokeWidth={2} /> Aviso
      </span>
    );
  return (
    <span className="state info">
      <Info size={16} strokeWidth={2} aria-hidden /> Info
    </span>
  );
}

/** Auditoria (canvas "Usuarios-lista"): gravidade em chips, busca por conta, IP ou evento e páginas de 8. */
export function AuditTable({ rows }: { rows: AuditRow[] }) {
  const [sev, setSev] = useState<"all" | AuditRow["sev"]>("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows.filter((r) => (sev === "all" || r.sev === sev) && (!t || `${r.event} ${r.account} ${r.ip} ${r.detail}`.toLowerCase().includes(t)));
  }, [rows, sev, q]);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const p = Math.min(page, pages);
  const shown = list.slice((p - 1) * PAGE, p * PAGE);

  return (
    <section className="stack users-sec" id="auditoria" aria-labelledby="auditoria-t">
      <div className="section-head">
        <div className="section-head-col">
          <h2 id="auditoria-t">Auditoria</h2>
          <span className="muted small">Os eventos de acesso e de dados do painel.</span>
        </div>
        <div className="collab-filters">
          {(["all", "info", "warn", "critical"] as const).map((k) => (
            <button
              key={k}
              type="button"
              className={`chip${sev === k ? " on" : ""}`}
              aria-pressed={sev === k}
              onClick={() => {
                setSev(k);
                setPage(1);
              }}
            >
              {k === "all" ? "Todas" : SEV[k]}
            </button>
          ))}
          <label className="dev-search">
            <Search size={16} strokeWidth={1.75} aria-hidden />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar conta, IP ou evento"
              aria-label="Buscar conta, IP ou evento"
            />
          </label>
        </div>
      </div>
      <div className="card list-card">
        <div className="table-wrap">
          <table className="gt audit-gt" style={{ "--cols": "150px 170px 120px 140px minmax(0,1fr) 110px", "--gap": "16px", "--row": "61px" } as React.CSSProperties}>
            <thead>
              <tr>
                <th>Data e hora</th>
                <th>Evento</th>
                <th>Conta</th>
                <th className="hide-sm">IP</th>
                <th className="hide-sm">Detalhe</th>
                <th>Gravidade</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && (
                <tr>
                  <td colSpan={6} className="muted">
                    Nenhum evento com esse filtro.
                  </td>
                </tr>
              )}
              {shown.map((r) => (
                <tr key={r.id}>
                  <td className="soft num">{r.when}</td>
                  <td className="strong5">{r.event}</td>
                  <td className="mono13">{r.account}</td>
                  <td className="hide-sm mono13 soft">{r.ip}</td>
                  <td className="hide-sm soft clamp2">
                    {r.detail}
                  </td>
                  <td>
                    <Sev s={r.sev} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="gt-foot gt-pager">
          <span>
            {list.length ? `${(p - 1) * PAGE + 1} a ${(p - 1) * PAGE + shown.length} de ${list.length} eventos` : "0 eventos"}
          </span>
          <span className="spacer" />
          {pages > 1 && (
            <nav className="pager" aria-label="Páginas">
              <button type="button" className="button" disabled={p <= 1} onClick={() => setPage(p - 1)} aria-label="Página anterior">
                <ChevronLeft size={18} strokeWidth={1.75} aria-hidden />
              </button>
              <span className="pager-label small">
                Página {p} de {pages}
              </span>
              <button type="button" className="button" disabled={p >= pages} onClick={() => setPage(p + 1)} aria-label="Próxima página">
                <ChevronRight size={18} strokeWidth={1.75} aria-hidden />
              </button>
            </nav>
          )}
        </div>
      </div>
    </section>
  );
}
