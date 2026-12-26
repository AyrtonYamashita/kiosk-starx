"use client";

import { useState } from "react";
import { Badge, Button, Card, Icon, Chip, Chips, ConfirmDialog, EmptyState, Pagination, SearchInput, Table, Td, Th, Tr, useToast } from "@/ds";
import type { Enrollment } from "@/lib/api";
import { revokeEnrollment } from "@/lib/actions";
import { TZ } from "@/lib/format";
import { useRun } from "../devices/[id]/DeviceForms";
import s from "./enroll.module.css";

type Filter = "all" | "active" | "expired" | "revoked";
const PAGE_SIZE = 8;
const FILTERS: [Filter, string][] = [
  ["all", "Todos"],
  ["active", "Ativos"],
  ["expired", "Expirados"],
  ["revoked", "Revogados"],
];

export const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });

/** Situação do código, com ícone e texto (Ativo, Expirado, Esgotado, Revogado). */
export function CodeStatus({ status }: { status: Enrollment["status"] }) {
  if (status === "active") return <Badge tone="success">Ativo</Badge>;
  if (status === "revoked") return <Badge tone="danger">Revogado</Badge>;
  return (
    <Badge tone="neutral" icon="relogio">
      {status === "exhausted" ? "Esgotado" : "Expirado"}
    </Badge>
  );
}

/** Copiar o código, com o aviso. */
export function CopyCode({ code }: { code: string }) {
  const toast = useToast();
  return (
    <Button
      variant="tertiary"
      size="sm"
      iconOnly
      icon="copiar"
      label={`Copiar o código ${code}`}
      className={s.copy}
      onClick={(e) => {
        e.stopPropagation();
        void navigator.clipboard.writeText(code).then(
          () => toast.show({ tone: "success", title: "Código copiado", message: "Pronto para colar no aparelho." }),
          () => toast.show({ tone: "danger", title: "Não foi possível copiar", message: `Copie à mão: ${code}` }),
        );
      }}
    />
  );
}

/** Revogar, com a confirmação. */
export function RevokeCode({ e, block }: { e: Enrollment; block?: boolean }) {
  const { run } = useRun();
  return (
    <ConfirmDialog
      title={`Revogar o código ${e.code}?`}
      description={`O código de ${e.name} deixa de aceitar novos aparelhos. Os aparelhos que já o usaram continuam funcionando. Esta ação não pode ser desfeita.`}
      confirmLabel="Revogar código"
      onConfirm={() => run(revokeEnrollment, { id: e.id }, { title: "Código revogado", message: "Ele não aceita mais novos aparelhos." })}
      trigger={
        <Button variant={block ? "secondary" : "tertiary"} size={block ? "md" : "sm"} icon="fechar" className={block ? s.revokeBlock : s.revoke} block={block} onClick={(ev) => ev.stopPropagation()}>
          {block ? "Revogar código" : "Revogar"}
        </Button>
      }
    />
  );
}

/** Usos: barra e "7 / 10" (sem limite: só o número e ∞). */
function Uses({ e }: { e: Enrollment }) {
  const pct = e.maxUses ? Math.min(100, (e.uses / e.maxUses) * 100) : 0;
  return (
    <span className={s.uses}>
      <span className={s.usesTrack} aria-hidden>
        {e.maxUses ? <span className={s.usesFill} data-off={e.status !== "active" ? "" : undefined} style={{ width: `${pct}%` }} /> : null}
      </span>
      <span className={s.usesN}>
        {e.uses} / {e.maxUses ?? "∞"}
      </span>
    </span>
  );
}

/**
 * Códigos criados: filtros por situação, busca por nome ou código e a tabela (no celular, cartões), 8 por página.
 * Clicar no código abre os detalhes; Revogar pede confirmação.
 */
export function CodeList({ enrollments, onOpen, narrow }: { enrollments: Enrollment[]; onOpen: (id: string) => void; narrow: boolean }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [pageState, setPageState] = useState({ key: "", n: 1 });
  const key = `${filter}|${q}`;
  const page = pageState.key === key ? pageState.n : 1;
  const list = enrollments.filter((e) => {
    if (filter === "active" && e.status !== "active") return false;
    if (filter === "expired" && e.status !== "expired" && e.status !== "exhausted") return false;
    if (filter === "revoked" && e.status !== "revoked") return false;
    const t = q.trim().toLowerCase();
    return !t || e.name.toLowerCase().includes(t) || e.code.toLowerCase().includes(t);
  });
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const pg = Math.min(page, pages);
  const shown = narrow ? list : list.slice((pg - 1) * PAGE_SIZE, pg * PAGE_SIZE);

  const filters = (
    <Chips aria-label="Situação dos códigos" className={s.filters}>
      {FILTERS.map(([k, label]) => (
        <Chip key={k} size="sm" pressed={filter === k} icon={filter === k ? "check" : undefined} onClick={() => setFilter(k)}>
          {label}
        </Chip>
      ))}
    </Chips>
  );
  const search = (
    <SearchInput
      controlClassName={s.search}
      value={q}
      onChange={(e) => setQ(e.target.value)}
      placeholder="Buscar por nome ou código"
      aria-label="Buscar por nome ou código"
    />
  );
  const empty = (
    <EmptyState
      icon="chave"
      center
      title={enrollments.length === 0 ? "Nenhum código ainda" : "Nenhum código com esse filtro"}
    >
      {enrollments.length === 0 ? "Crie um código e use-o no aparelho, no cabo USB ou no QR Code." : "Mude a situação ou a busca."}
    </EmptyState>
  );

  if (narrow) {
    return (
      <section className={s.mobileList} aria-label="Códigos criados">
        {filters}
        {search}
        {shown.length === 0 ? (
          empty
        ) : (
          <ul className={s.cards}>
            {shown.map((e) => (
              <li key={e.id} className={s.codeCard}>
                <div className={s.cardTop}>
                  <button type="button" className={s.nameBtn} onClick={() => onOpen(e.id)}>
                    {e.name}
                  </button>
                  <CodeStatus status={e.status} />
                </div>
                <div className={s.cardCode}>
                  <span className={s.code}>{e.code}</span>
                  <CopyCode code={e.code} />
                </div>
                <p className={s.cardFacts}>
                  <span>
                    {e.uses} / {e.maxUses ?? "∞"} usos
                  </span>
                  {e.expiresAt && <span>Validade {day(e.expiresAt)}</span>}
                  <span>{e.profileName ?? "Sem perfil"}</span>
                  {e.kind === "phone" && <span>Celular</span>}
                </p>
                {e.status === "active" && <RevokeCode e={e} block />}
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  return (
    <Card
      className={s.listCard}
      title={
        <span className={s.listTitle}>
          Códigos criados
          <span className={s.listCount}>
            {enrollments.length} {enrollments.length === 1 ? "código" : "códigos"}
          </span>
        </span>
      }
      actions={
        <div className={s.listTools}>
          {filters}
          {search}
        </div>
      }
    >
      {list.length === 0 ? (
        empty
      ) : (
        <>
          <Table caption="Códigos criados" className={s.table}>
            <thead>
              <tr>
                <Th className={s.colName}>Nome</Th>
                <Th className={s.colCode}>Código</Th>
                <Th className={s.colUses}>Usos</Th>
                <Th className={s.colDate}>Validade</Th>
                <Th className={s.colProfile}>Perfil</Th>
                <Th className={s.colStatus}>Status</Th>
                <Th className={s.colAction}>Ação</Th>
              </tr>
            </thead>
            <tbody>
              {shown.map((e) => (
                <Tr key={e.id} interactive onClick={() => onOpen(e.id)}>
                  <Td strong truncate>
                    <span className={s.nameCell}>
                    <button
                      type="button"
                      className={s.nameBtn}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        onOpen(e.id);
                      }}
                    >
                      {e.name}
                    </button>
                    {e.kind === "phone" && (
                      <span className={s.kindIcon} title="Código para celulares">
                        <Icon name="celular" size={14} />
                        <span className={s.srOnly}>, celular</span>
                      </span>
                    )}
                    </span>
                  </Td>
                  <Td>
                    <span className={s.codeCell}>
                      <span className={s.code}>{e.code}</span>
                      <CopyCode code={e.code} />
                    </span>
                  </Td>
                  <Td>
                    <Uses e={e} />
                  </Td>
                  <Td>{e.expiresAt ? day(e.expiresAt) : <span className={s.muted}>Sem validade</span>}</Td>
                  <Td truncate>{e.profileName ?? <span className={s.muted}>—</span>}</Td>
                  <Td>
                    <CodeStatus status={e.status} />
                  </Td>
                  {/* o diálogo de revogar é portal, mas os cliques dele sobem pela árvore do React: não abrem a linha */}
                  <Td onClick={(ev) => ev.stopPropagation()}>{e.status === "active" ? <RevokeCode e={e} /> : <span className={s.muted}>—</span>}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          {list.length > PAGE_SIZE && (
            <Pagination className={s.pager} page={pg} pageSize={PAGE_SIZE} total={list.length} onPage={(n) => setPageState({ key, n })} label="Páginas dos códigos" />
          )}
        </>
      )}
    </Card>
  );
}
