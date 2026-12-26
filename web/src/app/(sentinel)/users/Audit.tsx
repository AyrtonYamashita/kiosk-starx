"use client";

import { useMemo, useState } from "react";
import { Badge, Card, Chip, Chips, EmptyState, Pagination, SearchInput, Table, Td, Th } from "@/ds";
import type { AuditRow, Severity } from "./auditRows";
import s from "./users.module.css";

const PAGE = 10;
const SEV: Record<Severity, string> = { info: "Info", warn: "Aviso", critical: "Crítico" };

export function SevBadge({ sev }: { sev: Severity }) {
  if (sev === "critical")
    return (
      <Badge tone="danger" icon="fechar">
        Crítico
      </Badge>
    );
  if (sev === "warn")
    return (
      <Badge tone="warning" icon="alerta">
        Aviso
      </Badge>
    );
  return (
    <Badge tone="neutral" icon="ponto">
      Info
    </Badge>
  );
}

/** Auditoria: filtro por gravidade, busca por conta, IP, evento ou detalhe, e páginas de 10. */
export function Audit({ rows }: { rows: AuditRow[] }) {
  const [sev, setSev] = useState<"all" | Severity>("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows.filter((r) => (sev === "all" || r.sev === sev) && (!t || `${r.event} ${r.account} ${r.ip} ${r.detail}`.toLowerCase().includes(t)));
  }, [rows, sev, q]);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const p = Math.min(page, pages);
  const shown = list.slice((p - 1) * PAGE, p * PAGE);
  const pick = (v: "all" | Severity) => {
    setSev(v);
    setPage(1);
  };

  return (
    <Card padding="none" className={s.card}>
      <div className={s.auditHead}>
        <div className={s.cardHeadText}>
          <h2 className={s.cardTitle}>Auditoria</h2>
          <span className={s.cardCount}>Últimos eventos de acesso e de dados</span>
        </div>
        <div className={s.auditTools}>
          <SearchInput
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar conta, IP ou evento"
            aria-label="Buscar na auditoria"
            controlClassName={s.search}
          />
          <Chips role="group" aria-label="Gravidade">
            {(["all", "info", "warn", "critical"] as const).map((k) => (
              <Chip key={k} pressed={sev === k} icon={sev === k ? "check" : undefined} onClick={() => pick(k)}>
                {k === "all" ? "Todas" : SEV[k]}
              </Chip>
            ))}
          </Chips>
        </div>
      </div>

      {shown.length === 0 ? (
        <EmptyState icon="auditoria" title={rows.length ? "Nenhum evento com esse filtro" : "Nenhum evento ainda"} center />
      ) : (
        <>
          <div className={s.cardBody}>
            <Table caption="Auditoria" frameClassName={`${s.frame} ${s.auditTable}`}>
              <thead>
                <tr>
                  <Th className={s.colWhen}>Data e hora</Th>
                  <Th className={s.colEvent}>Evento</Th>
                  <Th className={s.colAccount}>Conta</Th>
                  <Th className={s.colIp}>IP</Th>
                  <Th>Detalhe</Th>
                  <Th className={s.colSev}>Gravidade</Th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <Td mono muted>
                      {r.when}
                    </Td>
                    <Td strong>{r.event}</Td>
                    <Td mono truncate>
                      {r.account}
                    </Td>
                    <Td mono muted className={s.colIp}>
                      {r.ip}
                    </Td>
                    <Td muted truncate title={r.detail || undefined}>
                      {r.detail || "—"}
                    </Td>
                    <Td>
                      <SevBadge sev={r.sev} />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
          <ul className={s.auditCards}>
            {shown.map((r) => (
              <li key={r.id} className={s.auditCard}>
                <span className={s.auditCardTop}>
                  <span className={s.itemTitle}>{r.event}</span>
                  <SevBadge sev={r.sev} />
                </span>
                {r.detail && <span className={s.itemSub}>{r.detail}</span>}
                <span className={s.auditCardMeta}>
                  <span className={s.mono}>{r.account}</span>
                  <span className={s.mono}>{r.when}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className={s.auditFoot}>
            <Pagination page={p} pageSize={PAGE} total={list.length} onPage={setPage} label="Páginas da auditoria" />
          </div>
        </>
      )}
    </Card>
  );
}
