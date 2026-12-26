import type { AuthEvent } from "@/lib/api";
import { TZ } from "@/lib/format";
import { EVENTS } from "../users/auditRows";

/* Auditoria da plataforma: o que aconteceu, a empresa envolvida e se deu certo, a partir de auth_events. */

export const CATS = { all: "Todos", access: "Acesso e segurança", tenants: "Empresas" } as const;
export type Cat = keyof typeof CATS;
export const PAGE_SIZE = 10;

const FAILED = new Set(["login_failure", "login_blocked", "lockout", "mfa_failure", "passkey_failure", "passkey_register_failed", "password_check_failed", "otp_send_failed"]);

export type PlatformAuditRow = { id: number; when: string; who: string; what: string; tenant: string; ip: string; ok: boolean };

const stamp = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", "");

export function platformAudit(events: AuthEvent[], names: Map<string, string>): PlatformAuditRow[] {
  return events.map((e) => {
    const d = e.details ?? {};
    const tid = typeof d.tenantId === "string" ? d.tenantId : null;
    const tenant = tid ? (names.get(tid) ?? (typeof d.name === "string" ? d.name : "Empresa removida")) : "Plataforma";
    return {
      id: e.id,
      when: stamp(e.createdAt),
      who: e.username ?? e.identifier ?? "—",
      what: EVENTS[e.event]?.[0] ?? e.event.replace(/_/g, " "),
      tenant,
      ip: e.ip ?? "—",
      ok: !FAILED.has(e.event),
    };
  });
}
