import { notFound } from "next/navigation";
import { CircleCheck, CircleX, Info, Lock } from "lucide-react";
import { TriangleAlert } from "@/components/animate-ui/icons/triangle-alert";
import { SessionsTable } from "@/components/SessionsTable";
import { unlock } from "@/lib/actions";
import { api, type AuthEvent, type Lockout, type Me, type SessionInfo, type UserInfo } from "@/lib/api";
import { dateTime, dayTime, relDay } from "@/lib/format";
import { EditUser, NewUserButton, UnlockButton } from "./UserForms";
import { PageHeader } from "@/components/PageHeader";
import { UsersTabs } from "./UsersTabs";

export const dynamic = "force-dynamic";

type Severity = "info" | "warn" | "critical";
/** Evento → [rótulo, gravidade]. */
const EVENT_LABEL: Record<string, [string, Severity]> = {
  login_success: ["Login realizado", "info"],
  login_failure: ["Falha de login", "warn"],
  login_blocked: ["Barrado (bloqueio)", "critical"],
  lockout: ["Conta bloqueada", "critical"],
  unlock: ["Desbloqueio", "info"],
  logout: ["Saiu", "info"],
  session_revoked: ["Sessão encerrada", "warn"],
  password_changed: ["Senha alterada", "info"],
  user_created: ["Usuário criado", "info"],
  user_updated: ["Usuário alterado", "info"],
  privacy_export: ["Dados de colaborador exportados", "warn"],
  privacy_anonymize: ["Colaborador anonimizado", "critical"],
  privacy_self_export: ["Baixou os próprios dados", "info"],
};

const REASON: Record<string, string> = { unknown_account: "conta inexistente", bad_password: "senha errada", disabled: "conta desativada" };

function SeverityCell({ s }: { s: Severity }) {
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

const initials = (u: UserInfo) => (u.displayName ?? u.username).replace(/[^\p{L}\p{N} ]/gu, "").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";

/**
 * Usuários do painel, e na mesma tela: bloqueios ativos, sessões ativas e auditoria.
 * Desktop: as quatro seções uma embaixo da outra. Celular: quatro abas.
 */
export default async function UsersPage() {
  const me = await api<Me>("/v1/admin/me");
  if (me.role !== "admin") notFound();
  const [{ users }, { lockouts }, { events }, { sessions }] = await Promise.all([
    api<{ users: UserInfo[] }>("/v1/admin/users"),
    api<{ lockouts: Lockout[] }>("/v1/admin/security/lockouts"),
    api<{ events: AuthEvent[] }>("/v1/admin/security/events?limit=100"),
    api<{ sessions: SessionInfo[] }>("/v1/admin/sessions?all=1"),
  ]);
  const active = users.filter((u) => !u.disabled).length;

  const usersSection = (
    <section className="stack users-sec" id="usuarios" aria-label="Usuários">
      <div className="card list-card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Usuário</th>
                <th>Cargo</th>
                <th>Situação</th>
                <th className="hide-sm">Último login</th>
                <th className="hide-sm" style={{ textAlign: "right" }}>
                  Sessões
                </th>
                <th>
                  <span className="sr-only">Editar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <span className="collab-who">
                      <span className="avatar" aria-hidden>
                        {initials(u)}
                      </span>
                      <span>
                        <strong>{u.displayName ?? u.username}</strong> {u.id === me.id && <span className="badge blue">você</span>}
                        <div className="muted small">
                          <span className="mono">@{u.username}</span>
                          {u.email ? ` · ${u.email}` : ""}
                        </div>
                      </span>
                    </span>
                  </td>
                  <td>{u.role === "admin" ? "Administrador" : "Operador"}</td>
                  <td>
                    {u.disabled ? (
                      <span className="state off">
                        <CircleX size={16} strokeWidth={2} aria-hidden /> Desativado
                      </span>
                    ) : u.lockedUntil ? (
                      <span className="state bad" title={`até ${dateTime(u.lockedUntil)}`}>
                        <Lock size={16} strokeWidth={2} aria-hidden /> Bloqueado
                      </span>
                    ) : (
                      <span className="state good">
                        <CircleCheck size={16} strokeWidth={2} aria-hidden /> Ativo
                      </span>
                    )}
                  </td>
                  <td className="hide-sm">{u.lastLoginAt ? relDay(u.lastLoginAt) : "nunca"}</td>
                  <td className="hide-sm mono" style={{ textAlign: "right" }}>
                    {u.activeSessions}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <EditUser user={u} self={u.id === me.id} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="list-foot muted small">
          {users.length} {users.length === 1 ? "usuário" : "usuários"} · {active} {active === 1 ? "ativo" : "ativos"}
        </div>
      </div>
    </section>
  );

  const locksSection = (
    <section className="stack users-sec" id="bloqueios" aria-labelledby="bloqueios-t">
      <div className="section-head-col">
        <h2 id="bloqueios-t">Bloqueios ativos</h2>
        <span className="muted small">
          5 senhas erradas bloqueiam a conta; 20 erros do mesmo IP bloqueiam o IP. O bloqueio cresce a cada vez (1 min → 5 min → 15 min → 1 h) e sai sozinho.
        </span>
      </div>
      {lockouts.length === 0 ? (
        <div className="card muted small">Nenhum bloqueio agora.</div>
      ) : (
        <div className="card list-card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Conta / IP</th>
                  <th>Tipo</th>
                  <th>Bloqueado até</th>
                  <th>
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {lockouts.map((l) => (
                  <tr key={`${l.kind}:${l.key}`}>
                    <td className="mono">{l.key}</td>
                    <td>{l.kind === "ip" ? "IP" : "Conta"}</td>
                    <td>
                      {dateTime(l.lockedUntil)} <span className="state bad">({l.level}º bloqueio)</span>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <UnlockButton kind={l.kind} keyValue={l.key} action={unlock} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );

  const sessionsSection = (
    <section className="stack users-sec" id="sessoes" aria-labelledby="sessoes-t">
      <div className="section-head-col">
        <h2 id="sessoes-t">Sessões ativas</h2>
        <span className="muted small">Quem está conectado agora.</span>
      </div>
      <div className="card list-card">
        <SessionsTable sessions={sessions} showUser />
      </div>
    </section>
  );

  const auditSection = (
    <section className="stack users-sec" id="auditoria" aria-labelledby="auditoria-t">
      <div className="section-head-col">
        <h2 id="auditoria-t">Auditoria</h2>
        <span className="muted small">Os últimos 100 eventos de acesso e de dados.</span>
      </div>
      <div className="card list-card">
        <div className="table-wrap">
          <table>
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
              {events.map((e) => {
                const [label, sev] = EVENT_LABEL[e.event] ?? [e.event, "info" as Severity];
                const reason = typeof e.details?.reason === "string" ? (REASON[e.details.reason] ?? e.details.reason) : null;
                return (
                  <tr key={e.id}>
                    <td>{relDay(e.createdAt)}</td>
                    <td>{label}</td>
                    <td className="mono small">{e.username ?? e.identifier ?? "—"}</td>
                    <td className="hide-sm mono small">{e.ip ?? "—"}</td>
                    <td className="hide-sm small muted">{reason ?? (e.details ? JSON.stringify(e.details).slice(0, 80) : "")}</td>
                    <td>
                      <SeverityCell s={sev} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );

  return (
    <div className="stack wide">
      <PageHeader title="Usuários" aside={<span>Quem acessa o painel</span>} actions={<NewUserButton />} />
      <UsersTabs
        tabs={[
          { id: "usuarios", label: "Usuários", content: usersSection },
          { id: "bloqueios", label: "Bloqueios", content: locksSection },
          { id: "sessoes", label: "Sessões", content: sessionsSection },
          { id: "auditoria", label: "Auditoria", content: auditSection },
        ]}
      />
    </div>
  );
}
