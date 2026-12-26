import type { AuthEvent, UserInfo } from "@/lib/api";
import { TZ } from "@/lib/format";

/* Auditoria: nome do evento, gravidade e um detalhe legível a partir do que a API grava em auth_events. */

export type Severity = "info" | "warn" | "critical";
export type AuditRow = { id: string; at: string; when: string; event: string; account: string; ip: string; detail: string; sev: Severity };

export const EVENTS: Record<string, [string, Severity]> = {
  login_success: ["Login realizado", "info"],
  login_password_ok: ["Senha conferida", "info"],
  login_failure: ["Falha de login", "warn"],
  login_blocked: ["Barrado pelo bloqueio", "critical"],
  lockout: ["Conta bloqueada", "critical"],
  unlock: ["Desbloqueio", "info"],
  logout: ["Saiu", "info"],
  session_revoked: ["Sessão encerrada", "warn"],
  password_changed: ["Senha alterada", "info"],
  password_rehashed: ["Senha regravada", "info"],
  password_check_failed: ["Senha atual incorreta", "warn"],
  user_created: ["Usuário criado", "info"],
  user_updated: ["Usuário alterado", "info"],
  mfa_challenge: ["Código enviado", "info"],
  mfa_success: ["Segundo passo conferido", "info"],
  mfa_failure: ["Segundo passo incorreto", "warn"],
  mfa_reset: ["2FA zerado", "warn"],
  otp_send_failed: ["E-mail do código falhou", "warn"],
  totp_enabled: ["App autenticador ativado", "info"],
  totp_disabled: ["App autenticador desativado", "warn"],
  passkey_registered: ["Passkey cadastrada", "info"],
  passkey_removed: ["Passkey removida", "warn"],
  passkey_failure: ["Passkey recusada", "warn"],
  passkey_register_failed: ["Cadastro de passkey falhou", "warn"],
  recovery_codes_generated: ["Códigos de recuperação gerados", "info"],
  trusted_device_revoked: ["Navegador confiável removido", "info"],
  privacy_export: ["Dados de colaborador exportados", "warn"],
  privacy_anonymize: ["Colaborador anonimizado", "critical"],
  privacy_self_export: ["Baixou os próprios dados", "info"],
  tenant_enter: ["Entrou na empresa (suporte)", "warn"],
  tenant_exit: ["Saiu da empresa (suporte)", "info"],
  tenant_created: ["Empresa criada", "info"],
  tenant_updated: ["Empresa alterada", "info"],
  tenant_plan_changed: ["Plano da empresa alterado", "info"],
  tenant_suspended: ["Empresa suspensa", "critical"],
  tenant_reactivated: ["Empresa reativada", "info"],
  device_assigned: ["Celular atribuído", "info"],
  device_kind_changed: ["Tipo de aparelho alterado", "info"],
  route_settings_update: ["Rotas: ajustes alterados", "info"],
  ops_shifts_update: ["Turnos alterados", "info"],
  ops_reader_on: ["Leitor SSW ligado", "info"],
};

const REASON: Record<string, string> = {
  unknown_account: "Conta inexistente",
  bad_password: "Senha errada",
  disabled: "Conta desativada",
  tenant_suspended: "Empresa suspensa",
};
const METHOD: Record<string, string> = { email: "código por e-mail", totp: "app autenticador", passkey: "passkey", recovery: "código de recuperação" };
const CHANGES: Record<string, string> = { displayName: "nome", email: "e-mail", role: "cargo", disabled: "situação", password: "senha" };

const min = (sec: unknown) => (typeof sec === "number" && sec > 0 ? `${Math.max(1, Math.round(sec / 60))} min` : null);

function detail(e: AuthEvent, users: Map<string, string>): string {
  const d = e.details ?? {};
  const who = (id: unknown) => (typeof id === "string" ? (users.get(id) ?? null) : null);
  switch (e.event) {
    case "login_failure":
      return typeof d.reason === "string" ? (REASON[d.reason] ?? d.reason) : "";
    case "login_success":
      return typeof d.mfa === "string" ? `Com ${METHOD[d.mfa] ?? d.mfa}` : d.method === "passkey" ? "Com passkey" : "";
    case "login_blocked":
      return min(d.retryAfterSec) ? `Libera em ${min(d.retryAfterSec)}` : "";
    case "lockout": {
      const parts = [min(d.accountSec) && `conta por ${min(d.accountSec)}`, min(d.ipSec) && `IP por ${min(d.ipSec)}`].filter(Boolean);
      return parts.length ? `Bloqueio: ${parts.join(", ")}${d.stage === "mfa" ? " (segundo passo)" : ""}` : "";
    }
    case "mfa_challenge":
    case "mfa_success":
      return typeof d.method === "string" ? `Por ${METHOD[d.method] ?? d.method}` : "";
    case "mfa_failure":
      return [typeof d.method === "string" && (METHOD[d.method] ?? d.method), typeof d.attempts === "number" && `tentativa ${d.attempts}`].filter(Boolean).join(", ");
    case "user_updated": {
      const ch = Array.isArray(d.changes) ? d.changes.map((x) => CHANGES[String(x)] ?? String(x)).join(", ") : "";
      const name = who(d.userId);
      return [name, ch].filter(Boolean).join(": ");
    }
    case "user_created":
      return [typeof d.username === "string" && d.username, d.role === "admin" ? "administrador" : d.role === "operator" ? "operador" : null].filter(Boolean).join(", ");
    case "mfa_reset":
      return who(d.userId) ? `De ${who(d.userId)}` : "";
    case "session_revoked":
      return who(d.owner) ? `Sessão de ${who(d.owner)}` : "";
    case "passkey_registered":
    case "passkey_removed":
      return typeof d.name === "string" ? d.name : "";
    case "tenant_enter":
      return typeof d.name === "string" ? d.name : "";
    case "privacy_export":
      return typeof d.cargas === "number" ? `${d.cargas} cargas` : "";
    case "unlock":
      return typeof d.key === "string" ? d.key : "";
    default:
      return "";
  }
}

const stamp = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).replace(",", "");

export function auditRows(events: AuthEvent[], users: UserInfo[]): AuditRow[] {
  const names = new Map(users.map((u) => [u.id, u.username]));
  return events.map((e) => {
    const [event, sev] = EVENTS[e.event] ?? [e.event.replace(/_/g, " "), "info" as Severity];
    return {
      id: String(e.id),
      at: e.createdAt,
      when: stamp(e.createdAt),
      event,
      account: e.username ?? e.identifier ?? "—",
      ip: e.ip ?? "—",
      detail: detail(e, names),
      sev,
    };
  });
}
