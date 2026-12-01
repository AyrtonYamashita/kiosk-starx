"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Ban, Search } from "lucide-react";
import type { Enrollment } from "@/lib/api";
import { revokeEnrollment } from "@/lib/actions";
import { ConfirmForm } from "@/components/ConfirmForm";
import { CopyButton } from "@/components/CopyButton";
import { EnrollStatus } from "@/components/EnrollStatus";
import { TZ } from "@/lib/format";

type Filter = "all" | "active" | "expired" | "revoked";
const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });

/** "Códigos criados": chips por status (com contagem), busca por nome ou código e a tabela com copiar e revogar. */
export function EnrollList({ enrollments }: { enrollments: Enrollment[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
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
  const chips: [Filter, string][] = [
    ["all", "Todos"],
    ["active", "Ativos"],
    ["expired", "Expirados"],
    ["revoked", "Revogados"],
  ];

  return (
    <section className="stack" style={{ gap: 10 }}>
      <div className="section-head">
        <h2>Códigos criados</h2>
        <div className="collab-filters">
          {chips.map(([k, label]) => (
            <button key={k} type="button" className={`chip${filter === k ? " on" : ""}`} aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {label} <span className="chip-n">{counts[k]}</span>
            </button>
          ))}
          <label className="dev-search">
            <Search size={16} strokeWidth={1.75} aria-hidden />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar nome ou código" aria-label="Buscar nome ou código" />
          </label>
        </div>
      </div>
      <div className="card list-card">
        <div className="table-wrap">
          <table className="dev-table">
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
              {list.map((e) => (
                <tr key={e.id}>
                  <td>
                    <Link href={`/enroll/${e.id}`} className="dev-link" style={{ fontFamily: "var(--font-sans)" }}>
                      {e.name}
                    </Link>
                  </td>
                  <td>
                    <span className="code-cell">
                      <span className="mono">{e.code}</span>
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
                      <span className="mono">
                        {e.uses}
                        <span className="muted"> / {e.maxUses ?? "∞"}</span>
                      </span>
                    </span>
                  </td>
                  <td>{e.expiresAt ? day(e.expiresAt) : "sem validade"}</td>
                  <td>{e.profileName ?? <span className="muted">—</span>}</td>
                  <td>
                    <EnrollStatus status={e.status} />
                  </td>
                  <td style={{ textAlign: "right" }}>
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
      </div>
    </section>
  );
}
