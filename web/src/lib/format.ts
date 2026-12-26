/** Fuso da operação (NEXT_PUBLIC_TIME_ZONE, padrão Cuiabá): todas as datas e horas do painel. */
export const TZ = process.env.NEXT_PUBLIC_TIME_ZONE || "America/Cuiaba";

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", { timeZone: TZ, dateStyle: "short", timeStyle: "short" });
}

/** Dia e hora sem o ano ("23/11 09:33"), para listas compactas no celular. */
export function dayTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso)
    .toLocaleString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    .replace(",", "");
}

/** "há 2 min", "há 3 h", "há 1 dia", "há 5 dias" */
export function ago(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "nunca";
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "agora";
  const m = Math.round(s / 60);
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return `há ${d} ${d === 1 ? "dia" : "dias"}`;
}

export function bytes(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  if (n >= 1_073_741_824) return `${(n / 1_073_741_824).toFixed(1).replace(".", ",").replace(/,0$/, "")} GB`;
  return `${Math.round(n / 1_048_576)} MB`;
}

/** Consumo de dados: KB abaixo de 1 MB, uma casa abaixo de 10 (ex.: "320 KB", "4,2 MB", "86 MB", "1,3 GB"). */
export function dataSize(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  if (n <= 0) return "0";
  const fmt = (v: number) => (v < 10 ? v.toFixed(1).replace(".", ",").replace(/,0$/, "") : String(Math.round(v)));
  if (n < 1_048_576) return `${Math.max(1, Math.round(n / 1024))} KB`;
  if (n < 1_073_741_824) return `${fmt(n / 1_048_576)} MB`;
  return `${fmt(n / 1_073_741_824)} GB`;
}

export function uptime(ms: number | null | undefined): string {
  if (!ms) return "—";
  const min = Math.floor(ms / 60_000);
  if (min < 60) return `${min} min`;
  if (min < 1440) return `${Math.floor(min / 60)} h ${min % 60} min`;
  return `${Math.floor(min / 1440)} d ${Math.floor((min % 1440) / 60)} h`;
}

export const kioskModeLabel: Record<string, string> = { app: "App único", apps: "Grade de apps", web: "Site" };

export const networkLabel: Record<string, string> = { wifi: "Wi-Fi", cellular: "Dados móveis", ethernet: "Cabo", none: "Sem rede", other: "Outra" };

export const enrollmentStatus: Record<"active" | "expired" | "exhausted" | "revoked", [string, string]> = {
  active: ["ok", "ativo"],
  expired: ["off", "expirado"],
  exhausted: ["off", "esgotado"],
  revoked: ["danger", "revogado"],
};

/** Situação da configuração do painel no aparelho: [classe do badge, rótulo, explicação]. */
export const configStatusLabel: Record<"none" | "applied" | "modified" | "pending" | "error", [string, string, string]> = {
  none: ["off", "local", "sem perfil: o aparelho usa a configuração feita nele"],
  applied: ["ok", "aplicada", "o aparelho está com a configuração do painel"],
  modified: ["warn", "alterada no aparelho", "aplicada, mas alterada depois no próprio aparelho; reaplique para desfazer"],
  pending: ["warn", "pendente", "o aparelho recebe no próximo contato"],
  error: ["danger", "configuração recusada", "o aparelho recusou a configuração do painel"],
};

export const commandLabel: Record<string, string> = {
  reboot: "Reiniciar",
  lock: "Bloquear tela",
  message: "Mensagem",
  screenshot: "Captura de tela",
  reload: "Recarregar kiosk",
  install_app: "Instalar app",
  uninstall_app: "Remover app",
};

/** Situação do comando: [classe do badge, rótulo]. */
export const commandStatusLabel: Record<"pending" | "sent" | "ok" | "failed" | "expired" | "canceled", [string, string]> = {
  pending: ["warn", "aguardando o aparelho"],
  sent: ["warn", "em execução"],
  ok: ["ok", "concluído"],
  failed: ["danger", "falhou"],
  expired: ["off", "expirou"],
  canceled: ["off", "cancelado"],
};

/** Nome padrão do cadastro (o mesmo da API): modelo + 4 últimos do serial. */
export function defaultDeviceName(model: string | null, serial: string | null) {
  return [model, serial ? serial.slice(-4) : null].filter(Boolean).join(" ") || "Aparelho";
}

/** "Hoje, 11:10", "Ontem, 17:40" ou "28/11, 07:59" (fuso da operação), como nas listas do canvas. */
export function relDay(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const ymd = (x: Date) => x.toLocaleDateString("en-CA", { timeZone: TZ });
  const time = d.toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
  if (ymd(d) === ymd(new Date(now))) return `Hoje, ${time}`;
  if (ymd(d) === ymd(new Date(now - 86_400_000))) return `Ontem, ${time}`;
  return `${d.toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit" })}, ${time}`;
}
