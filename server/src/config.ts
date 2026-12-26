import crypto from "node:crypto";
import path from "node:path";

export interface Config {
  port: number;
  databaseUrl: string;
  /** Schema do Postgres (os testes usam um schema descartável). */
  dbSchema: string;
  /** URL pública da API (vai no QR e no app): https://kiosk-api.exemplo.com.br */
  publicUrl: string;
  /** Pasta com os APKs publicados e o release.json. */
  apkDir: string;
  /** Repositório de apps (APKs enviados pelo painel). */
  appsDir: string;
  /** Origens do painel que podem enviar APKs direto para a API (CORS): https://kiosk.exemplo.com */
  panelOrigins: string[];
  /** Atualiza o app do kiosk nos aparelhos quando um APK mais novo é publicado (release.json). */
  autoUpdateApp: boolean;
  /** Tamanho máximo de um APK enviado ao repositório (MB). A Cloudflare (plano grátis) aceita até 100 MB. */
  maxApkMb: number;
  adminUsername?: string;
  adminPassword?: string;
  checkinIntervalSec: number;
  /** Sessão do painel: validade máxima (h) e expiração por inatividade (h). */
  sessionTtlHours: number;
  sessionIdleHours: number;
  /**
   * Segredo compartilhado com o servidor do painel (Vercel): com ele, a API confia no IP e no navegador reais que o
   * painel repassa (X-Client-IP / X-Client-UA). Sem ele, o IP visto é o da Vercel.
   */
  panelSecret?: string;
  /** 2FA obrigatório (código por e-mail no mínimo). Desligado: login só com senha, como antes. */
  authRequire2fa: boolean;
  /** Segredo para o HMAC dos códigos (e-mail e recuperação) e dos navegadores confiáveis. */
  authSecret: string;
  /** Resend (só no servidor). Sem chave: os e-mails não saem (aviso no log). */
  resendApiKey?: string;
  mailFrom: string;
  otpTtlMin: number;
  trustDays: number;
  /** Passkeys: domínio (RP ID) e endereços do painel aceitos. Produção: pstarx.com e https://kiosk.pstarx.com. */
  webauthnRpId: string;
  webauthnOrigins: string[];
  /** Leitura do SSW: dias que os eventos brutos ficam guardados (as cargas ficam para sempre) e os sinais de vida. */
  opsRetentionDays: number;
  opsHeartbeatRetentionDays: number;
  /** Códigos de barras bipados: dias guardados (padrão 365). */
  opsScanRetentionDays: number;
  /** Carga aberta de coletor sem sinal há tanto tempo (min) é encerrada pela API como "signal_lost". */
  opsSignalLostMin: number;
  /** Prazos de guarda (LGPD, retention.ts), em dias. */
  retention: {
    operationIdentifiedDays: number;
    screenshotDays: number;
    commandDays: number;
    authEventDays: number;
    authUnknownDays: number;
    adminDisabledDays: number;
    /** pontos do histórico de rotas */
    routeDays: number;
  };
  /** Atrás do Caddy: usa X-Forwarded-For para o IP do aparelho. */
  trustProxy: boolean;
  /**
   * Notificações no celular (Web Push): par de chaves VAPID (`npx web-push generate-vapid-keys`). A privada fica só
   * no .env do servidor. Sem as duas, as notificações ficam desligadas. O subject identifica quem envia (https: ou mailto:).
   */
  vapidPublicKey?: string;
  vapidPrivateKey?: string;
  vapidSubject: string;
  /** Fuso da operação (IANA): dias do histórico e "hoje" das cargas. */
  timeZone: string;
  logLevel: string;
}

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`variável de ambiente ${name} não definida`);
  return v;
}

function authSecret(): string {
  const s = process.env.AUTH_SECRET;
  if (s && s.length >= 32) return s;
  if ((process.env.AUTH_REQUIRE_2FA ?? "false") === "true") throw new Error("AUTH_SECRET (32+ caracteres) é obrigatório com AUTH_REQUIRE_2FA=true");
  // desenvolvimento: segredo por processo (códigos não sobrevivem a um reinício)
  return crypto.randomBytes(32).toString("base64url");
}

/** Prazo em dias (inteiro, 1 ou mais). */
function days(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) throw new Error(`${name} precisa ser um número inteiro de dias (1 ou mais)`);
  return n;
}

function minutes(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) throw new Error(`${name} precisa ser um número inteiro de minutos (1 ou mais)`);
  return n;
}

/** Fuso da operação (TIME_ZONE, padrão Cuiabá): nome IANA válido, sem caracteres que não caibam num literal SQL. */
function timeZone(): string {
  const tz = process.env.TIME_ZONE || "America/Cuiaba";
  if (!/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)*$/.test(tz)) throw new Error(`TIME_ZONE inválido: ${tz}`);
  try {
    new Intl.DateTimeFormat("pt-BR", { timeZone: tz });
  } catch {
    throw new Error(`TIME_ZONE desconhecido: ${tz}`);
  }
  return tz;
}

/** Quem envia as notificações (VAPID): o serviço de push só aceita https: ou mailto:. */
function vapidSubject(): string {
  const v = process.env.VAPID_SUBJECT || "https://kiosk.pstarx.com";
  if (!/^(https:\/\/|mailto:)\S+$/.test(v)) throw new Error("VAPID_SUBJECT precisa começar com https:// ou mailto:");
  return v;
}

export function loadConfig(): Config {
  return {
    port: Number(process.env.PORT ?? 3100),
    databaseUrl: required("DATABASE_URL"),
    dbSchema: process.env.DB_SCHEMA ?? "public",
    publicUrl: required("PUBLIC_URL").replace(/\/+$/, ""),
    apkDir: path.resolve(process.env.APK_DIR ?? "data/apks"),
    appsDir: path.resolve(process.env.APPS_DIR ?? "data/apps"),
    panelOrigins: (process.env.PANEL_ORIGINS ?? "http://localhost:3000")
      .split(",")
      .map((o) => o.trim().replace(/\/+$/, ""))
      .filter(Boolean),
    autoUpdateApp: (process.env.AUTO_UPDATE_APP ?? "true") === "true",
    maxApkMb: Number(process.env.MAX_APK_MB ?? 95),
    adminUsername: process.env.ADMIN_USERNAME,
    adminPassword: process.env.ADMIN_PASSWORD,
    checkinIntervalSec: Number(process.env.CHECKIN_INTERVAL_SEC ?? 60),
    sessionTtlHours: Number(process.env.SESSION_TTL_HOURS ?? 48),
    sessionIdleHours: Number(process.env.SESSION_IDLE_HOURS ?? 8),
    panelSecret: process.env.PANEL_SECRET || undefined,
    authRequire2fa: (process.env.AUTH_REQUIRE_2FA ?? "false") === "true",
    authSecret: authSecret(),
    resendApiKey: process.env.RESEND_API_KEY || undefined,
    mailFrom: process.env.MAIL_FROM ?? "Sentinel MDM <no-reply@pstarx.com>",
    otpTtlMin: Number(process.env.OTP_TTL_MIN ?? 10),
    trustDays: Number(process.env.TRUST_DAYS ?? 30),
    webauthnRpId: process.env.WEBAUTHN_RP_ID ?? "localhost",
    webauthnOrigins: (process.env.WEBAUTHN_ORIGINS ?? process.env.PANEL_ORIGINS ?? "http://localhost:3000")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    opsRetentionDays: days("OPS_RETENTION_DAYS", 90),
    opsHeartbeatRetentionDays: days("OPS_HEARTBEAT_RETENTION_DAYS", 7),
    opsScanRetentionDays: days("OPS_SCAN_RETENTION_DAYS", 365),
    // 3 min: o card fecha logo e mostra o motivo; se o coletor voltar na mesma placa, a carga é reaberta
    opsSignalLostMin: minutes("OPS_SIGNAL_LOST_MIN", 3),
    retention: {
      operationIdentifiedDays: days("OPS_OPERATION_IDENTIFIED_DAYS", 365),
      screenshotDays: days("SCREENSHOT_RETENTION_DAYS", 7),
      commandDays: days("COMMAND_RETENTION_DAYS", 180),
      authEventDays: days("AUTH_EVENT_RETENTION_DAYS", 365),
      authUnknownDays: days("AUTH_UNKNOWN_RETENTION_DAYS", 30),
      adminDisabledDays: days("ADMIN_DISABLED_ANONYMIZE_DAYS", 365),
      routeDays: days("ROUTE_RETENTION_DAYS", 30),
    },
    trustProxy: (process.env.TRUST_PROXY ?? "true") === "true",
    logLevel: process.env.LOG_LEVEL ?? "info",
    timeZone: timeZone(),
    vapidPublicKey: process.env.VAPID_PUBLIC_KEY || undefined,
    vapidPrivateKey: process.env.VAPID_PRIVATE_KEY || undefined,
    vapidSubject: vapidSubject(),
  };
}
