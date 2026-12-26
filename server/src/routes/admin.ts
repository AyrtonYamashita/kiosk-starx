import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import type { Config } from "../config.js";
import { hashPassword, needsRehash, newEnrollmentCode, newToken, sha256, verifyPassword } from "../crypto.js";
import { setTenant, type Db } from "../db.js";
import { redactConfig } from "../kioskConfig.js";
import { provisioningPayload, readRelease } from "../release.js";
import { appRepoRoutes, kioskReleaseRoutes } from "./apps.js";
import { commandRoutes } from "./commands.js";
import { configStatus, profileRoutes } from "./profiles.js";
import { DisplayName, securityRoutes } from "./security.js";
import { mfaAccountRoutes, mfaDeps, mfaPublicRoutes, revokeTrust } from "./mfa.js";
import { passkeyAccountRoutes, passkeyPublicRoutes } from "./passkeys.js";
import { opsAdminRoutes } from "./opsAdmin.js";
import { privacyRoutes } from "./privacy.js";
import { pushRoutes } from "./push.js";
import type { Push } from "../push.js";
import { OPS_READER_ON_SQL } from "../ops.js";
import type { OpsLive } from "../opsLive.js";
import type { Mailer } from "../mfa.js";
import { adminLockKey, audit, clearLock, lockedFor, lockKey, recordFailure } from "../auth.js";
import { requireTenant, tenantOf, tenantPlan } from "../tenant.js";
import { platformRoutes } from "./platform.js";
import { routeDays, routeOf, routeSchedule, ScheduleBody } from "../routeHistory.js";
import type { Waker } from "../wake.js";

declare module "fastify" {
  interface FastifyRequest {
    admin?: {
      id: string;
      username: string;
      displayName: string | null;
      email: string | null;
      role: "admin" | "operator";
      sessionId: string;
      /** empresa que a requisição vê: a do usuário, ou a que a plataforma "entrou" (suporte) */
      tenantId: string | null;
      platform: boolean;
      /** plataforma dentro de uma empresa ("entrar como") */
      acting: boolean;
    };
  }
}

/** Login por usuário ou e-mail. */
const Login = z.object({
  username: z.string().trim().min(1).max(200),
  password: z.string().min(1).max(256),
  /** "confiar neste navegador" (cookie do painel): pula o segundo fator por 30 dias */
  trustToken: z.string().max(200).optional(),
});

/** 429 com Retry-After e mensagem genérica (não diz se a conta existe). */
function tooMany(reply: FastifyReply, sec: number) {
  reply.header("retry-after", String(sec));
  const min = Math.ceil(sec / 60);
  return reply.code(429).send({
    error: "too_many_attempts",
    message: `Muitas tentativas. Tente de novo em ${sec < 60 ? `${sec} s` : `${min} min`}.`,
    retryAfterSec: sec,
  });
}
const ChangePassword = z.object({ current: z.string().min(1), next: z.string().min(10).max(256) });
/** Renomear e/ou marcar como piloto (recebe antes as versões novas do app e do leitor do SSW). */
const DeviceKind = z.enum(["collector", "phone"]);
const DevicePatch = z
  // nome vazio = volta ao nome padrão do cadastro (modelo + 4 últimos do serial)
  .object({
    name: z.string().trim().max(80).optional(),
    pilot: z.boolean().optional(),
    // coletor ou celular (celular não lê o SSW nem aparece no Acompanhamento)
    kind: DeviceKind.optional(),
    // quem está com o aparelho; vazio ou null = ninguém
    assignee: z.string().trim().max(80).nullable().optional(),
    // número do chip digitado no painel (quando o chip não traz o número); vazio ou null = nenhum
    phoneNumber: z
      .string()
      .trim()
      .max(32)
      .regex(/^[0-9+()\-. ]*$/, "só números, espaços, +, -, ( e )")
      .nullable()
      .optional(),
    // linhas por gaveta do chip ("0", "1"): número digitado e franquia em MB; substitui tudo (null = nenhuma)
    lines: z
      .record(
        z.string().regex(/^[0-9]$/),
        z.object({
          number: z.string().trim().max(32).regex(/^[0-9+()\-. ]*$/, "só números, espaços, +, -, ( e )").nullable(),
          planMb: z.number().int().positive().max(10_000_000).nullable(),
        }),
      )
      .nullable()
      .optional(),
  })
  .refine(
    (b) => b.name !== undefined || b.pilot !== undefined || b.kind !== undefined || b.assignee !== undefined || b.phoneNumber !== undefined || b.lines !== undefined,
  );
const CreateCode = z.object({
  name: z.string().trim().min(1).max(80),
  kind: DeviceKind.optional(),
  maxUses: z.number().int().min(1).max(100_000).nullable().optional(),
  expiresInDays: z.number().int().min(1).max(3650).nullable().optional(),
  initialConfig: z.record(z.string(), z.unknown()).nullable().optional(),
  profileId: z.uuid().nullable().optional(),
});
const Qr = z.object({
  wifi: z
    .object({
      ssid: z.string().min(1).max(64),
      password: z.string().max(128).optional(),
      security: z.enum(["WPA", "WEP", "NONE"]).optional(),
      hidden: z.boolean().optional(),
    })
    .nullable()
    .optional(),
});

/** Fora disso, o aparelho é considerado offline. */
export function onlineWindowSec(config: Config) {
  return config.checkinIntervalSec * 3;
}

export async function adminRoutes(app: FastifyInstance, opts: { db: Db; config: Config; waker: Waker; mailer: Mailer; live: OpsLive; push: Push }) {
  const { db, config, waker } = opts;
  const { beginMfa } = mfaDeps(db, config, opts.mailer);
  await app.register(mfaPublicRoutes, { db, config, mailer: opts.mailer });
  await app.register(passkeyPublicRoutes, { db, config });

  async function requireAdmin(req: FastifyRequest, reply: FastifyReply) {
    const auth = req.headers.authorization;
    if (!auth?.startsWith("Bearer ")) return reply.code(401).send({ error: "unauthorized" });
    const tokenHash = sha256(auth.slice(7));
    // vale até a validade máxima (2 dias) e enquanto não ficar parada além do limite de inatividade (8 h)
    const r = await db.query(
      `UPDATE sessions s SET last_used_at = now() FROM admins a
       WHERE s.token_hash = $1 AND s.stage = 'full' AND s.expires_at > now() AND s.last_used_at > now() - make_interval(hours => $2)
         AND a.id = s.admin_id AND a.disabled_at IS NULL
       RETURNING s.id AS session_id, s.tenant_id, s.acting_tenant_id, a.id, a.username, a.display_name, a.email, a.role, a.platform,
                 (SELECT status FROM tenants t WHERE t.id = s.tenant_id) AS tenant_status`,
      [tokenHash, config.sessionIdleHours],
    );
    if (!r.rows[0]) {
      // sessão vencida por inatividade/validade: sai do banco (logout no servidor)
      // (só sessão normal: a provisória do 2FA não é derrubada por quem a usa numa rota do painel)
      await db.query("DELETE FROM sessions WHERE token_hash = $1 AND stage = 'full'", [tokenHash]);
      return reply.code(401).send({ error: "unauthorized" });
    }
    const a = r.rows[0];
    // empresa suspensa pela plataforma: os usuários dela não entram
    if (a.tenant_status === "suspended") {
      return reply.code(403).send({ error: "tenant_suspended", message: "Empresa suspensa. Fale com o suporte da PStarX." });
    }
    // a plataforma vê a empresa em que "entrou"; os demais, sempre a própria
    const tenantId: string | null = a.platform ? (a.acting_tenant_id ?? null) : a.tenant_id;
    // banco (RLS): a requisição passa a ver só os dados dessa empresa (a plataforma fora de uma, nenhuma)
    setTenant(tenantId);
    // empresa: sempre a da sessão (copiada do usuário no login), nunca de cabeçalho, URL ou corpo. Vazia = plataforma.
    req.admin = {
      id: a.id,
      username: a.username,
      displayName: a.display_name,
      email: a.email,
      role: a.role,
      sessionId: a.session_id,
      tenantId,
      platform: a.platform === true,
      acting: a.platform === true && !!a.acting_tenant_id,
    };
  }

  // ---------------------------------------------------------------- sessão

  app.post("/v1/admin/login", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const body = Login.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "invalid_body" });
    const identifier = body.data.username;
    const ipKey = lockKey("ip", req.ip);
    const accountKey = lockKey("account", identifier);

    // bloqueado (IP ou conta): nem confere a senha
    const blocked = Math.max(await lockedFor(db, "ip", ipKey), await lockedFor(db, "account", accountKey));
    if (blocked > 0) {
      await audit(db, req, "login_blocked", { identifier, details: { retryAfterSec: blocked } });
      return tooMany(reply, blocked);
    }

    // O e-mail é único no sistema todo; o nome de usuário, só dentro da empresa. Nome repetido em mais de uma empresa:
    // vale a conta cuja senha confere (o login não pergunta a empresa).
    const cols = "id, tenant_id, username, email, password_hash, disabled_at";
    let candidates = (await db.query(`SELECT ${cols} FROM admins WHERE lower(email) = lower($1)`, [identifier])).rows;
    if (!candidates.length) candidates = (await db.query(`SELECT ${cols} FROM admins WHERE username = $1 ORDER BY created_at LIMIT 5`, [identifier])).rows;
    // conta bloqueada pelo segundo fator (erros de código contam na conta, qualquer que seja o identificador digitado)
    const mfaBlocked = async (a: { id: string; username: string; email: string | null }) => {
      const sec = await lockedFor(db, "account", adminLockKey(a));
      if (sec > 0) await audit(db, req, "login_blocked", { adminId: a.id, identifier, details: { retryAfterSec: sec } });
      return sec;
    };
    if (candidates.length === 1) {
      const sec = await mfaBlocked(candidates[0]);
      if (sec > 0) return tooMany(reply, sec);
    }
    // conta inexistente gasta o mesmo tempo (hash falso): a resposta não revela quais contas existem
    let admin = candidates.length === 1 ? candidates[0] : undefined;
    let passwordOk = false;
    if (!candidates.length) await verifyPassword(body.data.password, await DUMMY_HASH_PROMISE());
    for (const c of candidates) {
      if (await verifyPassword(body.data.password, c.password_hash)) {
        admin = c;
        passwordOk = true;
        break;
      }
    }
    if (passwordOk && candidates.length > 1) {
      const sec = await mfaBlocked(admin!);
      if (sec > 0) return tooMany(reply, sec);
    }
    // empresa suspensa: mesma resposta de conta desativada (a mensagem certa aparece depois, na sessão)
    const suspended = passwordOk && admin.tenant_id
      ? (await db.query("SELECT 1 FROM tenants WHERE id = $1 AND status = 'suspended'", [admin.tenant_id])).rowCount
      : 0;
    if (suspended) {
      await audit(db, req, "login_failure", { adminId: admin.id, identifier, details: { reason: "tenant_suspended" } });
      return reply.code(403).send({ error: "tenant_suspended", message: "Empresa suspensa. Fale com o suporte da PStarX." });
    }
    const ok = passwordOk && !admin.disabled_at;
    if (!ok) {
      const reason = !admin ? "unknown_account" : admin.disabled_at ? "disabled" : "bad_password";
      const lockIp = await recordFailure(db, "ip", ipKey);
      const lockAccount = await recordFailure(db, "account", accountKey);
      await audit(db, req, "login_failure", { adminId: admin?.id ?? null, identifier, details: { reason } });
      if (lockIp || lockAccount) {
        await audit(db, req, "lockout", { adminId: admin?.id ?? null, identifier, details: { ipSec: lockIp, accountSec: lockAccount } });
      }
      req.log.warn({ identifier, reason }, "login recusado");
      return reply.code(401).send({ error: "invalid_credentials", message: "usuário ou senha incorretos" });
    }

    await clearLock(db, "account", accountKey);
    await clearLock(db, "ip", ipKey);
    // senha antiga (scrypt): regrava em Argon2id agora que a senha certa está em mãos
    if (needsRehash(admin.password_hash)) {
      await db.query("UPDATE admins SET password_hash = $2 WHERE id = $1", [admin.id, await hashPassword(body.data.password)]);
      await audit(db, req, "password_rehashed", { adminId: admin.id, details: { to: "argon2id" } });
    }
    // segundo fator: com AUTH_REQUIRE_2FA (e navegador não confiável), a resposta é a etapa 2, não a sessão
    const mfa = await beginMfa(req, admin, body.data.trustToken);
    if (mfa) {
      await audit(db, req, "login_password_ok", { adminId: admin.id, identifier, details: { codeSent: mfa.codeSent } });
      return mfa;
    }
    // sessão nova a cada login (rotação): o token anterior do navegador, se houver, o painel descarta
    const token = newToken();
    const expires = new Date(Date.now() + config.sessionTtlHours * 3600_000);
    await db.query("INSERT INTO sessions (admin_id, token_hash, expires_at, ip, user_agent) VALUES ($1, $2, $3, $4, $5)", [
      admin.id,
      sha256(token),
      expires,
      req.ip,
      (req.headers["user-agent"] ?? "").toString().slice(0, 300) || null,
    ]);
    await db.query("DELETE FROM sessions WHERE expires_at < now() OR last_used_at < now() - make_interval(hours => $1)", [config.sessionIdleHours]);
    await db.query("DELETE FROM email_otps WHERE created_at < now() - interval '1 day'");
    await audit(db, req, "login_success", { adminId: admin.id, identifier });
    return { token, expiresAt: expires.toISOString(), idleHours: config.sessionIdleHours };
  });

  app.register(async (priv) => {
    priv.addHook("preHandler", requireAdmin);

    priv.post("/v1/admin/logout", async (req) => {
      await db.query("DELETE FROM sessions WHERE id = $1", [req.admin!.sessionId]);
      await audit(db, req, "logout", { adminId: req.admin!.id });
      return { ok: true };
    });

    priv.get("/v1/admin/me", async (req) => {
      const t = req.admin!.tenantId ? (await db.query("SELECT id, name, slug FROM tenants WHERE id = $1", [req.admin!.tenantId])).rows[0] : null;
      return {
        id: req.admin!.id,
        username: req.admin!.username,
        displayName: req.admin!.displayName,
        email: req.admin!.email,
        role: req.admin!.role,
        platform: req.admin!.platform,
        acting: req.admin!.acting,
        tenant: t ? { id: t.id, name: t.name, slug: t.slug } : null,
        // plano da empresa: o painel esconde o que não foi contratado e mostra as vagas de coletor
        plan: t ? await tenantPlan(db, t.id) : null,
      };
    });

    // conta e segurança: valem também para o usuário da plataforma (as rotas de empresa conferem por dentro)
    await priv.register(securityRoutes, { db, config });
    await priv.register(mfaAccountRoutes, { db, config });
    await priv.register(passkeyAccountRoutes, { db, config });
    await priv.register(privacyRoutes, { db, config });
    await priv.register(pushRoutes, { db, push: opts.push });
    await priv.register(kioskReleaseRoutes, { db, config });
    await priv.register(platformRoutes, { db, config });

    /** O próprio nome de exibição (vazio = volta a mostrar o nome de usuário). */
    priv.patch("/v1/admin/me", async (req, reply) => {
      const body = z.object({ displayName: DisplayName }).safeParse(req.body);
      if (!body.success) return reply.code(400).send({ error: "invalid_body", message: "nome: até 80 caracteres" });
      await db.query("UPDATE admins SET display_name = $2 WHERE id = $1", [req.admin!.id, body.data.displayName]);
      await audit(db, req, "user_updated", { adminId: req.admin!.id, details: { userId: req.admin!.id, changes: ["displayName"] } });
      return { ok: true, displayName: body.data.displayName };
    });

    priv.post("/v1/admin/password", async (req, reply) => {
      const body = ChangePassword.safeParse(req.body);
      if (!body.success) return reply.code(400).send({ error: "invalid_body", message: "a nova senha precisa ter pelo menos 10 caracteres" });
      const row = (await db.query("SELECT password_hash FROM admins WHERE id = $1", [req.admin!.id])).rows[0];
      if (!(await verifyPassword(body.data.current, row.password_hash))) return reply.code(400).send({ error: "invalid_password", message: "senha atual incorreta" });
      await db.query("UPDATE admins SET password_hash = $2, password_changed_at = now() WHERE id = $1", [req.admin!.id, await hashPassword(body.data.next)]);
      // derruba as outras sessões
      await db.query("DELETE FROM sessions WHERE admin_id = $1 AND id <> $2", [req.admin!.id, req.admin!.sessionId]);
      await revokeTrust(db, req.admin!.id);
      await audit(db, req, "password_changed", { adminId: req.admin!.id });
      return { ok: true };
    });

    // ---------------------------------------------------------------- dados da empresa (só com empresa na sessão)
    await priv.register(async (ten) => {
    ten.addHook("preHandler", requireTenant);
    await ten.register(profileRoutes, { db, waker });
    await ten.register(commandRoutes, { db, waker });
    await ten.register(appRepoRoutes, { db, config });
    await ten.register(opsAdminRoutes, { db, config, live: opts.live, waker });

    // ---------------------------------------------------------------- aparelhos

    ten.get("/v1/admin/devices", async (req) => {
      const r = await db.query(
        `SELECT d.id, d.name, d.serial, d.manufacturer, d.model, d.android_version, d.app_version, d.enrolled_at, d.last_seen_at, d.last_ip,
                d.info->'battery' AS battery, d.info->'network' AS network, d.info->'app' AS app, d.config_revision, d.config_source,
                (d.info->>'uptimeMs')::bigint AS uptime_ms, d.info_updated_at, d.info->'session' AS session,
                d.config->'kiosk'->>'mode' AS kiosk_mode, (d.config->'kiosk'->>'enabled')::boolean AS kiosk_enabled,
                d.last_seen_at > now() - make_interval(secs => $1) AS online,
                d.profile_id, p.name AS profile_name, p.config AS profile_config, d.config_overrides, d.config_nonce, d.applied_hash, d.failed_hash,
                ${OPS_READER_ON_SQL} AS ops_reader_on, d.pilot, s.ssw_user, d.transferred_at, d.kind, d.assignee, d.assigned_at,
                d.info->'app'->'isDeviceOwner' AS device_owner
         FROM devices d LEFT JOIN profiles p ON p.id = d.profile_id LEFT JOIN ops_device_state s ON s.device_id = d.id
         WHERE d.tenant_id = $2 ORDER BY d.name`,
        [onlineWindowSec(config), tenantOf(req)],
      );
      return {
        onlineWindowSec: onlineWindowSec(config),
        devices: r.rows.map((d) => ({
          id: d.id,
          name: d.name,
          serial: d.serial,
          manufacturer: d.manufacturer,
          model: d.model,
          androidVersion: d.android_version,
          appVersion: d.app_version,
          enrolledAt: d.enrolled_at,
          lastSeenAt: d.last_seen_at,
          lastIp: d.last_ip,
          online: d.online === true,
          battery: d.battery ?? null,
          network: d.network
            ? {
                type: d.network.type,
                ssid: d.network.wifi?.ssid ?? null,
                rssi: d.network.wifi?.rssi ?? null,
                ip: d.network.ipAddresses?.[0] ?? null,
                mac: d.network.wifiMac ?? null,
                // dados móveis (app 0.5.10+): geração, nível 0 a 4, dBm e operadora
                cellular: d.network.cellular ?? null,
              }
            : null,
          // tempo ligado no último contato (o painel soma o tempo desde então, se o aparelho está online)
          uptimeMs: d.uptime_ms !== null ? Number(d.uptime_ms) : null,
          infoUpdatedAt: d.info_updated_at,
          // usuário logado no SSW (leitura da fase 2.4); antes dela, info.session.user (reservado)
          loggedUser: d.ssw_user ?? (typeof d.session?.user === "string" && d.session.user ? d.session.user : null),
          opsReader: d.ops_reader_on === true,
          pilot: d.pilot === true,
          kioskActive: d.app?.kioskActive ?? null,
          kioskMode: d.kiosk_mode,
          kioskEnabled: d.kiosk_enabled,
          configRevision: d.config_revision,
          profileId: d.profile_id,
          profileName: d.profile_name,
          hasOverrides: !!d.config_overrides,
          configStatus: configStatus(d).status,
          // cadastrado depois com o código de outra empresa: o token daqui não vale mais
          transferredAt: d.transferred_at,
          kind: d.kind,
          assignee: d.assignee,
          assignedAt: d.assigned_at,
          // app dono do aparelho (configurado zerado): controle total; false = só monitorado; null = app antigo, sem a informação
          deviceOwner: typeof d.device_owner === "boolean" ? d.device_owner : null,
        })),
      };
    });

    ten.get("/v1/admin/devices/:id", async (req, reply) => {
      const { id } = req.params as { id: string };
      if (!z.uuid().safeParse(id).success) return reply.code(404).send({ error: "not_found" });
      const r = await db.query(
        `SELECT d.*, e.name AS enrollment_name, d.last_seen_at > now() - make_interval(secs => $2) AS online,
                p.name AS profile_name, p.config AS profile_config, p.managed_apps,
                (SELECT ssw_user FROM ops_device_state s WHERE s.device_id = d.id) AS ssw_user,
                (SELECT branch FROM ops_device_state s WHERE s.device_id = d.id) AS ssw_branch,
                ${OPS_READER_ON_SQL} AS ops_reader_on
         FROM devices d LEFT JOIN enrollment_codes e ON e.id = d.enrollment_code_id LEFT JOIN profiles p ON p.id = d.profile_id
         WHERE d.id = $1 AND d.tenant_id = $3`,
        [id, onlineWindowSec(config), tenantOf(req)],
      );
      const d = r.rows[0];
      if (!d) return reply.code(404).send({ error: "not_found" });
      return {
        id: d.id,
        name: d.name,
        serial: d.serial,
        manufacturer: d.manufacturer,
        model: d.model,
        androidVersion: d.android_version,
        appVersion: d.app_version,
        enrolledAt: d.enrolled_at,
        enrollmentName: d.enrollment_name,
        lastSeenAt: d.last_seen_at,
        lastIp: d.last_ip,
        online: d.online === true,
        info: d.info,
        infoUpdatedAt: d.info_updated_at,
        apps: d.apps ?? [],
        appsUpdatedAt: d.apps_updated_at,
        config: d.config,
        configRevision: d.config_revision,
        configSource: d.config_source,
        configUpdatedAt: d.config_updated_at,
        profileId: d.profile_id,
        profileName: d.profile_name,
        overrides: redactConfig(d.config_overrides),
        configStatus: configStatus(d).status,
        applyError: d.apply_error,
        applyWarnings: d.apply_warnings ?? [],
        appliedAt: d.applied_at,
        appVersionCode: d.app_version_code,
        managedApps: (d.managed_apps as string[] | null) ?? [],
        managedStatus: d.managed_status ?? {},
        lastScreenshotAt: d.last_screenshot_at,
        // leitura do SSW: obrigatória (sempre ligada)
        opsReader: d.ops_reader_on === true,
        pilot: d.pilot === true,
        sswUser: d.ssw_user ?? null,
        // unidade (filial do SSW) em que o coletor está operando
        sswBranch: d.ssw_branch ?? null,
        transferredAt: d.transferred_at,
        kind: d.kind,
        assignee: d.assignee,
        assignedAt: d.assigned_at,
        phoneNumber: d.phone_number,
        simLines: d.sim_lines ?? null,
        deviceOwner: typeof d.info?.app?.isDeviceOwner === "boolean" ? d.info.app.isDeviceOwner : null,
      };
    });

    // ------------------------------------------------ histórico de rotas (celulares; routeHistory.ts)

    /** Dias com rota e, com ?date=AAAA-MM-DD (no fuso da operação), os pontos desse dia. */
    ten.get("/v1/admin/devices/:id/route", async (req, reply) => {
      const { id } = req.params as { id: string };
      const { date } = req.query as { date?: string };
      if (!z.uuid().safeParse(id).success) return reply.code(404).send({ error: "not_found" });
      if (date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return reply.code(400).send({ error: "invalid_date" });
      const tenant = tenantOf(req);
      const dev = (await db.query("SELECT 1 FROM devices WHERE id = $1 AND tenant_id = $2", [id, tenant])).rowCount;
      if (!dev) return reply.code(404).send({ error: "not_found" });
      const tz = config.timeZone;
      const [days, schedule, points] = await Promise.all([
        routeDays(db, tenant, id, tz),
        routeSchedule(db, tenant, tz),
        date ? routeOf(db, tenant, id, date, tz) : Promise.resolve(null),
      ]);
      return { days, schedule, date: date ?? null, points };
    });

    /** Expediente da gravação da rota (vale para todos os celulares da empresa). Só administradores mudam. */
    ten.get("/v1/admin/route-settings", async (req) => routeSchedule(db, tenantOf(req), config.timeZone));
    ten.put("/v1/admin/route-settings", async (req, reply) => {
      if (req.admin?.role !== "admin") return reply.code(403).send({ error: "forbidden", message: "só administradores" });
      const b = ScheduleBody.safeParse(req.body);
      if (!b.success) return reply.code(400).send({ error: "invalid_body", message: b.error.issues[0]?.message });
      const days = [...new Set(b.data.days)].sort();
      await db.query("UPDATE ops_settings SET route_history = $2, route_days = $3, route_start = $4, route_end = $5, updated_at = now() WHERE tenant_id = $1", [
        tenantOf(req),
        b.data.on,
        days,
        b.data.start,
        b.data.end,
      ]);
      await audit(db, req, "route_settings_update", { adminId: req.admin!.id, details: { ...b.data, days } });
      // os celulares ficam sabendo no próximo check-in; o aviso antecipa
      const phones = await db.query<{ id: string }>("SELECT id FROM devices WHERE tenant_id = $1 AND kind = 'phone'", [tenantOf(req)]);
      waker.wake(phones.rows.map((r) => r.id));
      return routeSchedule(db, tenantOf(req), config.timeZone);
    });

    ten.patch("/v1/admin/devices/:id", async (req, reply) => {
      const { id } = req.params as { id: string };
      const body = DevicePatch.safeParse(req.body);
      if (!body.success || !z.uuid().safeParse(id).success) return reply.code(400).send({ error: "invalid_body" });
      const { name, pilot, kind } = body.data;
      // responsável: undefined = não mexe; "" ou null = ninguém
      const setAssignee = body.data.assignee !== undefined;
      const assignee = body.data.assignee ? body.data.assignee : null;
      if (body.data.phoneNumber !== undefined) {
        const phone = body.data.phoneNumber?.replace(/\s+/g, " ").trim() || null;
        const p = await db.query("UPDATE devices SET phone_number = $3 WHERE id = $1 AND tenant_id = $2", [id, tenantOf(req), phone]);
        if (!p.rowCount) return reply.code(404).send({ error: "not_found" });
        if (name === undefined && pilot === undefined && kind === undefined && !setAssignee && body.data.lines === undefined) return { ok: true };
      }
      if (body.data.lines !== undefined) {
        // limpa os vazios; o número da primeira linha vira o phone_number (o campo antigo, que as listas mostram)
        const lines: Record<string, { number: string | null; planMb: number | null }> = {};
        for (const [slot, l] of Object.entries(body.data.lines ?? {})) {
          const number = l.number?.replace(/\s+/g, " ").trim() || null;
          if (number || l.planMb) lines[slot] = { number, planMb: l.planMb };
        }
        const slots = Object.keys(lines).sort();
        const first = slots.length ? lines[slots[0]].number : null;
        const p = await db.query("UPDATE devices SET sim_lines = $3, phone_number = $4 WHERE id = $1 AND tenant_id = $2", [
          id,
          tenantOf(req),
          slots.length ? JSON.stringify(lines) : null,
          first,
        ]);
        if (!p.rowCount) return reply.code(404).send({ error: "not_found" });
        if (name === undefined && pilot === undefined && kind === undefined && !setAssignee) return { ok: true };
      }
      const r = await db.query(
        `UPDATE devices d SET name = CASE WHEN $2::text IS NULL THEN d.name
                                          WHEN $2 = '' THEN COALESCE(NULLIF(concat_ws(' ', d.model, right(d.serial, 4)), ''), 'Aparelho')
                                          ELSE $2 END,
                              pilot = COALESCE($3::boolean, d.pilot),
                              kind = COALESCE($5::text, d.kind),
                              assignee = CASE WHEN $6 THEN $7::text ELSE d.assignee END,
                              assigned_at = CASE WHEN $6 AND $7::text IS DISTINCT FROM o.assignee_before THEN (CASE WHEN $7::text IS NULL THEN NULL ELSE now() END)
                                                 ELSE d.assigned_at END
         FROM (SELECT id, pilot AS before, kind AS kind_before, assignee AS assignee_before FROM devices WHERE id = $1 AND tenant_id = $4 FOR UPDATE) o
         WHERE d.id = o.id RETURNING o.before, o.kind_before, o.assignee_before`,
        [id, name ?? null, pilot ?? null, tenantOf(req), kind ?? null, setAssignee, assignee],
      );
      if (!r.rowCount) return reply.code(404).send({ error: "not_found" });
      const before = r.rows[0];
      if (kind !== undefined && kind !== before.kind_before) {
        await audit(db, req, "device_kind_changed", { adminId: req.admin?.id ?? null, details: { deviceId: id, from: before.kind_before, to: kind } });
        // a leitura do SSW liga/desliga com o tipo: o aparelho fica sabendo no próximo check-in; o aviso antecipa
        waker.wake([id]);
      }
      if (setAssignee && assignee !== before.assignee_before) {
        await audit(db, req, "device_assigned", { adminId: req.admin?.id ?? null, details: { deviceId: id, from: before.assignee_before, to: assignee } });
      }
      if (pilot !== undefined && pilot !== r.rows[0].before) {
        await audit(db, req, pilot ? "device_pilot_on" : "device_pilot_off", { adminId: req.admin?.id ?? null, details: { deviceId: id } });
        // o coletor recebe a versão do novo grupo no próximo check-in; o aviso antecipa
        waker.wake([id]);
      }
      return { ok: true };
    });

    /** Remove do painel. O token deixa de valer: o aparelho mostra "removido do painel" até ser cadastrado de novo. */
    ten.delete("/v1/admin/devices/:id", async (req, reply) => {
      const { id } = req.params as { id: string };
      if (!z.uuid().safeParse(id).success) return reply.code(404).send({ error: "not_found" });
      const r = await db.query("DELETE FROM devices WHERE id = $1 AND tenant_id = $2", [id, tenantOf(req)]);
      if (!r.rowCount) return reply.code(404).send({ error: "not_found" });
      opts.live.removed(id, tenantOf(req));
      return { ok: true };
    });

    // ---------------------------------------------------------------- códigos de cadastro

    ten.get("/v1/admin/enrollments", async (req) => {
      const r = await db.query(
        `SELECT e.*, (SELECT count(*)::int FROM devices d WHERE d.enrollment_code_id = e.id) AS devices, p.name AS profile_name
         FROM enrollment_codes e LEFT JOIN profiles p ON p.id = e.profile_id WHERE e.tenant_id = $1 ORDER BY e.created_at DESC`,
        [tenantOf(req)],
      );
      return {
        release: readRelease(config.apkDir),
        enrollments: r.rows.map(codeJson),
      };
    });

    ten.post("/v1/admin/enrollments", async (req, reply) => {
      const body = CreateCode.safeParse(req.body);
      if (!body.success) return reply.code(400).send({ error: "invalid_body", details: body.error.issues });
      const b = body.data;
      const tenantId = tenantOf(req);
      if (b.profileId && !(await db.query("SELECT 1 FROM profiles WHERE id = $1 AND tenant_id = $2", [b.profileId, tenantId])).rowCount) {
        return reply.code(400).send({ error: "invalid_profile", message: "perfil não existe" });
      }
      const expires = b.expiresInDays ? new Date(Date.now() + b.expiresInDays * 86_400_000) : null;
      const r = await db.query(
        `INSERT INTO enrollment_codes (tenant_id, code, name, max_uses, expires_at, initial_config, profile_id, kind) VALUES ($7, $1, $2, $3, $4, $5, $6, $8)
         RETURNING *, 0 AS devices, (SELECT name FROM profiles WHERE id = $6) AS profile_name`,
        [newEnrollmentCode(), b.name, b.maxUses ?? null, expires, b.initialConfig ?? null, b.profileId ?? null, tenantId, b.kind ?? "collector"],
      );
      return codeJson(r.rows[0]);
    });

    ten.delete("/v1/admin/enrollments/:id", async (req, reply) => {
      const { id } = req.params as { id: string };
      if (!z.uuid().safeParse(id).success) return reply.code(404).send({ error: "not_found" });
      const r = await db.query("UPDATE enrollment_codes SET revoked_at = now() WHERE id = $1 AND tenant_id = $2 AND revoked_at IS NULL", [id, tenantOf(req)]);
      if (!r.rowCount) return reply.code(404).send({ error: "not_found" });
      return { ok: true };
    });

    /** Conteúdo do QR de provisionamento (o painel desenha o QR). O Wi-Fi vai só no QR, não fica gravado. */
    ten.post("/v1/admin/enrollments/:id/qr", async (req, reply) => {
      const { id } = req.params as { id: string };
      const body = Qr.safeParse(req.body ?? {});
      if (!body.success || !z.uuid().safeParse(id).success) return reply.code(400).send({ error: "invalid_body" });
      const e = (await db.query("SELECT * FROM enrollment_codes WHERE id = $1 AND tenant_id = $2", [id, tenantOf(req)])).rows[0];
      if (!e) return reply.code(404).send({ error: "not_found" });
      const release = readRelease(config.apkDir);
      if (!release) return reply.code(409).send({ error: "no_release", message: "nenhum APK publicado no servidor (veja deploy/README.md)" });
      return {
        payload: provisioningPayload(release, {
          publicUrl: config.publicUrl,
          code: e.code,
          initialConfig: e.initial_config,
          wifi: body.data.wifi ?? undefined,
        }),
        release,
      };
    });
    });
  });

  function codeJson(e: Record<string, any>) {
    const now = Date.now();
    const status = e.revoked_at
      ? "revoked"
      : e.expires_at && new Date(e.expires_at).getTime() <= now
        ? "expired"
        : e.max_uses !== null && e.uses >= e.max_uses
          ? "exhausted"
          : "active";
    return {
      id: e.id,
      code: e.code,
      name: e.name,
      maxUses: e.max_uses,
      uses: e.uses,
      devices: e.devices ?? 0,
      expiresAt: e.expires_at,
      revokedAt: e.revoked_at,
      createdAt: e.created_at,
      initialConfig: e.initial_config,
      profileId: e.profile_id,
      profileName: e.profile_name ?? null,
      kind: e.kind,
      status,
      serverUrl: config.publicUrl,
    };
  }
}

// hash falso (Argon2id, mesmos parâmetros) para gastar o mesmo tempo quando a conta não existe: o tempo de resposta
// não revela quais contas existem. Calculado uma vez, na primeira tentativa.
let dummyHash: Promise<string> | null = null;
const DUMMY_HASH_PROMISE = () => (dummyHash ??= hashPassword(newToken()));

export async function ensureAdmin(db: Db, config: Config, log: { info: (msg: string) => void }) {
  const count = Number((await db.query("SELECT count(*) FROM admins")).rows[0].count);
  if (count > 0 || !config.adminUsername || !config.adminPassword) return;
  // instalação nova: admin da primeira empresa (usuário da plataforma se marca à parte; veja docs/multiempresa.md)
  await db.query("INSERT INTO admins (tenant_id, username, password_hash) VALUES ((SELECT id FROM tenants ORDER BY created_at LIMIT 1), $1, $2)", [
    config.adminUsername,
    await hashPassword(config.adminPassword),
  ]);
  log.info(`administrador inicial "${config.adminUsername}" criado (troque a senha e remova ADMIN_PASSWORD do .env)`);
}
