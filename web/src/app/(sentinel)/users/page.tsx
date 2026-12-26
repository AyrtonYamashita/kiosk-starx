import { notFound } from "next/navigation";
import { api, type AuthEvent, type Lockout, type Me, type SessionInfo, type UserInfo } from "@/lib/api";
import { auditRows } from "./auditRows";
import { UsersView } from "./UsersView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Usuários · Sentinel MDM" };

/** Usuários (Proto-Usuarios): contas, bloqueios ativos, sessões de todos e auditoria. Só administradores. */
export default async function UsersPage() {
  const me = await api<Me>("/v1/admin/me");
  if (me.role !== "admin") notFound();
  const [{ users }, { lockouts }, { events }, { sessions }] = await Promise.all([
    api<{ users: UserInfo[] }>("/v1/admin/users"),
    api<{ lockouts: Lockout[] }>("/v1/admin/security/lockouts"),
    api<{ events: AuthEvent[] }>("/v1/admin/security/events?limit=200"),
    api<{ sessions: SessionInfo[] }>("/v1/admin/sessions?all=1"),
  ]);
  return <UsersView meId={me.id} users={users} lockouts={lockouts} sessions={sessions} audit={auditRows(events, users)} />;
}
