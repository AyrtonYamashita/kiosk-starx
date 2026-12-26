"use client";

import { useState } from "react";
import { Avatar, Badge, Button, Card, ConfirmDialog, Icon, PageHeader, Segmented, Table, Td, Th, Tr, type IconName } from "@/ds";
import { endMySession, unlockKey } from "@/lib/actions";
import type { Lockout, SessionInfo, UserInfo } from "@/lib/api";
import { useMediaQuery } from "@/lib/client";
import { ago, dateTime, relDay } from "@/lib/format";
import { useRun } from "../devices/[id]/DeviceForms";
import { browserName } from "../account/Row";
import { Audit } from "./Audit";
import type { AuditRow } from "./auditRows";
import { NewUserDrawer, UserDrawer } from "./UserDrawer";
import s from "./users.module.css";

type Tab = "usuarios" | "bloqueios" | "sessoes" | "auditoria";

export const roleName = (u: Pick<UserInfo, "role">) => (u.role === "admin" ? "Administrador" : "Operador");
const nameOf = (u: UserInfo) => u.displayName ?? u.username;
const kindIcon = (ua: string | null): IconName => (ua && /Android|iPhone|iPad|Mobile/.test(ua) ? "celular" : "sessoes");

export function Situation({ user }: { user: UserInfo }) {
  if (user.disabled)
    return (
      <Badge tone="neutral" icon="ponto">
        Desativado
      </Badge>
    );
  if (user.lockedUntil)
    return (
      <span title={`Bloqueado até ${dateTime(user.lockedUntil)}`}>
        <Badge tone="danger" icon="cadeado">
          Bloqueado
        </Badge>
      </span>
    );
  return (
    <Badge tone="success" icon="check">
      Ativo
    </Badge>
  );
}

type Props = { meId: string; users: UserInfo[]; lockouts: Lockout[]; sessions: SessionInfo[]; audit: AuditRow[] };

/**
 * Usuários. Desktop e tablet: Contas, depois Bloqueios e Sessões lado a lado, e a Auditoria. Celular: quatro abas.
 * Um usuário abre a gaveta de edição; "Novo usuário" abre a de criação.
 */
export function UsersView({ meId, users, lockouts, sessions, audit }: Props) {
  const narrow = useMediaQuery("(max-width: 767px)");
  const [tab, setTab] = useState<Tab>("usuarios");
  const [editing, setEditing] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const edit = (id: string) => {
    setEditing(id);
    setEditOpen(true);
  };
  const [creating, setCreating] = useState(false);
  const [now] = useState(() => Date.now());
  const current = users.find((u) => u.id === editing) ?? null;
  const active = users.filter((u) => !u.disabled).length;
  const count = `${users.length} ${users.length === 1 ? "usuário" : "usuários"}, ${active} ${active === 1 ? "ativo" : "ativos"}`;

  const accounts = (
    <Card padding="none" className={s.card}>
      <div className={s.cardHead}>
        <h2 className={s.cardTitle}>Contas</h2>
        <span className={s.cardCount}>{count}</span>
      </div>
      <div className={s.cardBody}>
        <Table caption="Contas do painel" frameClassName={s.frame}>
          <thead>
            <tr>
              <Th>Usuário</Th>
              <Th className={s.colRole}>Cargo</Th>
              <Th className={s.colState}>Situação</Th>
              <Th className={s.colLogin}>Último login</Th>
              <Th num className={s.colSessions}>
                Sessões
              </Th>
              <Th shrink className={s.colAction}>
                <span className="sr-only">Ação</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <Tr key={u.id} interactive onClick={() => edit(u.id)}>
                <Td>
                  <span className={s.who}>
                    <Avatar name={nameOf(u)} size="sm" />
                    <span className={s.whoText}>
                      <span className={s.whoName}>
                        {nameOf(u)}
                        {u.id === meId && (
                          <Badge tone="info" icon={false}>
                            Você
                          </Badge>
                        )}
                      </span>
                      <span className={s.whoSub}>{u.email ?? `@${u.username}`}</span>
                    </span>
                  </span>
                </Td>
                <Td>{roleName(u)}</Td>
                <Td>
                  <Situation user={u} />
                </Td>
                <Td muted suppressHydrationWarning>
                  {u.lastLoginAt ? relDay(u.lastLoginAt, now) : "Nunca"}
                </Td>
                <Td num className={s.colSessions}>
                  {u.activeSessions || "—"}
                </Td>
                <Td shrink>
                  <Button
                    size="sm"
                    variant="tertiary"
                    icon="editar"
                    aria-label={`Editar ${nameOf(u)}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      edit(u.id);
                    }}
                  >
                    Editar
                  </Button>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </div>
    </Card>
  );

  const accountCards = (
    <>
      <span className={s.mobileCount}>{count}</span>
      <ul className={s.userCards}>
        {users.map((u) => (
          <li key={u.id}>
            <button type="button" className={s.userCard} onClick={() => edit(u.id)} aria-label={`Editar ${nameOf(u)}`}>
              <span className={s.userCardHead}>
                <Avatar name={nameOf(u)} />
                <span className={s.whoText}>
                  <span className={s.whoName}>
                    {nameOf(u)}
                    {u.id === meId && (
                      <Badge tone="info" icon={false}>
                        Você
                      </Badge>
                    )}
                  </span>
                  <span className={s.whoSub}>{u.email ?? `@${u.username}`}</span>
                </span>
                <Icon name="seta-direita" size={18} className={s.chevron} />
              </span>
              <span className={s.userCardRow}>
                <span>{roleName(u)}</span>
                <Situation user={u} />
              </span>
              <span className={s.userCardFoot} suppressHydrationWarning>
                Último login {u.lastLoginAt ? relDay(u.lastLoginAt, now) : "nunca"}
                {u.activeSessions > 0 && `, ${u.activeSessions} ${u.activeSessions === 1 ? "sessão" : "sessões"}`}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );

  const locks = <Locks lockouts={lockouts} />;
  const live = <Sessions sessions={sessions} users={users} now={now} />;
  const log = <Audit rows={audit} />;

  return (
    <div className={s.page}>
      <PageHeader
        title="Usuários"
        subtitle="Contas, acessos e auditoria do painel"
        actions={
          <Button icon="mais" onClick={() => setCreating(true)}>
            Novo usuário
          </Button>
        }
        mobileActions={<Button icon="mais" iconOnly label="Novo usuário" onClick={() => setCreating(true)} />}
      />

      {narrow ? (
        <>
          <Segmented
            label="Seções de Usuários"
            value={tab}
            onChange={(v) => setTab(v as Tab)}
            className={s.tabs}
            options={[
              { value: "usuarios", label: "Usuários" },
              { value: "bloqueios", label: "Bloqueios" },
              { value: "sessoes", label: "Sessões" },
              { value: "auditoria", label: "Auditoria" },
            ]}
          />
          {tab === "usuarios" ? accountCards : tab === "bloqueios" ? locks : tab === "sessoes" ? live : log}
        </>
      ) : (
        <>
          {accounts}
          <div className={s.pair}>
            {locks}
            {live}
          </div>
          {log}
        </>
      )}

      <UserDrawer user={current} self={current?.id === meId} open={editOpen} onOpenChange={setEditOpen} />
      <NewUserDrawer open={creating} onOpenChange={setCreating} />
    </div>
  );
}

/* ───────── bloqueios ativos ───────── */

function Locks({ lockouts }: { lockouts: Lockout[] }) {
  const { run } = useRun();
  return (
    <Card className={s.card}>
      <div className={s.sideHead}>
        <h2 className={s.cardTitle}>Bloqueios ativos</h2>
        <p className={s.sideHint}>Contas com mais de 5 senhas erradas (e IPs com 20). Saem sozinhos com o tempo; um administrador pode desbloquear antes.</p>
      </div>
      {lockouts.length === 0 ? (
        <p className={s.empty}>
          <Icon name="sucesso" size={18} />
          Nenhum bloqueio agora.
        </p>
      ) : (
        <ul className={s.list}>
          {lockouts.map((l) => (
            <li key={`${l.kind}:${l.key}`} className={s.item}>
              <span className={s.lockIcon}>
                <Icon name="cadeado" size={18} />
              </span>
              <span className={s.itemText}>
                <span className={s.itemMono}>{l.key}</span>
                <span className={s.itemSub}>
                  {l.kind === "ip" ? "IP" : "Conta"}, {l.level}º bloqueio, até {dateTime(l.lockedUntil)}
                </span>
              </span>
              <ConfirmDialog
                title={`Desbloquear ${l.kind === "ip" ? "o IP" : "a conta"} ${l.key}?`}
                description="As tentativas voltam a contar do zero."
                tone="warning"
                confirmLabel="Desbloquear"
                onConfirm={() =>
                  run(unlockKey, { kind: l.kind, key: l.key }, { title: l.kind === "ip" ? "IP desbloqueado" : "Conta desbloqueada", message: `${l.key} já pode entrar de novo.` })
                }
                trigger={
                  <Button size="sm" variant="secondary" icon="cadeado-aberto">
                    Desbloquear
                  </Button>
                }
              />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ───────── sessões ativas (todos os usuários) ───────── */

function Sessions({ sessions, users, now }: { sessions: SessionInfo[]; users: UserInfo[]; now: number }) {
  const { run } = useRun();
  const names = new Map(users.map((u) => [u.username, nameOf(u)]));
  return (
    <Card className={s.card}>
      <div className={s.sideHead}>
        <h2 className={s.cardTitle}>Sessões ativas</h2>
        <p className={s.sideHint}>Quem está conectado agora.</p>
      </div>
      {sessions.length === 0 ? (
        <p className={s.empty}>Nenhuma sessão ativa.</p>
      ) : (
        <ul className={s.list}>
          {sessions.map((x) => {
            const who = names.get(x.username) ?? x.username;
            return (
              <li key={x.id} className={s.item}>
                <span className={s.itemIcon}>
                  <Icon name={kindIcon(x.userAgent)} size={18} />
                </span>
                <span className={s.itemText}>
                  <span className={s.itemTitle}>{who}</span>
                  <span className={s.itemSub} suppressHydrationWarning>
                    {browserName(x.userAgent)}, <span className={s.mono}>{x.ip ?? "IP desconhecido"}</span>, ativa {ago(x.lastUsedAt, now)}
                  </span>
                </span>
                {x.current ? (
                  <span className={s.thisOne}>Esta sessão</span>
                ) : (
                  <ConfirmDialog
                    title="Encerrar esta sessão?"
                    description={`${who}: ${browserName(x.userAgent)}${x.ip ? `, IP ${x.ip}` : ""}. Quem estiver nela precisa entrar de novo.`}
                    confirmLabel="Encerrar"
                    onConfirm={() => run(endMySession, { id: x.id }, { title: "Sessão encerrada", message: "O acesso foi removido do navegador." })}
                    trigger={
                      <Button size="sm" variant="secondary">
                        Encerrar
                      </Button>
                    }
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
