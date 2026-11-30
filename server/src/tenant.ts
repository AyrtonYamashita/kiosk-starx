import type { FastifyReply, FastifyRequest } from "fastify";

/**
 * Empresa da requisição do painel: sempre a da sessão (copiada do usuário no login), nunca de cabeçalho, URL ou
 * corpo. Só chamar atrás de `requireTenant`.
 */
export function tenantOf(req: FastifyRequest): string {
  const t = req.admin?.tenantId;
  if (!t) throw new Error("rota de empresa sem empresa na sessão");
  return t;
}

/** Rotas com dados de uma empresa: o usuário da plataforma (sem empresa) não entra. */
export async function requireTenant(req: FastifyRequest, reply: FastifyReply) {
  if (!req.admin?.tenantId) {
    return reply.code(403).send({ error: "no_tenant", message: "Usuário da plataforma: esta tela é de uma empresa." });
  }
}

// ---------------------------------------------------------------- plano (limite de coletores e módulos)

/** Módulos além do kiosk/MDM (a base). Igual ao CHECK de tenants.modules (migração 024). */
export const MODULES = ["ssw_reader"] as const;
export type Module = (typeof MODULES)[number];

export interface TenantPlan {
  /** null = sem limite */
  deviceLimit: number | null;
  /** coletores cadastrados (os transferidos para outra empresa não contam) */
  devicesUsed: number;
  modules: Module[];
}

/** SQL dos coletores que contam no limite da empresa `tenantSql`. */
export const DEVICES_USED_SQL = (tenantSql: string) => `(SELECT count(*)::int FROM devices d WHERE d.tenant_id = ${tenantSql} AND d.transferred_at IS NULL)`;

/** SQL (sobre `devices d`): a empresa do coletor tem a leitura do SSW. */
export const SSW_READER_MODULE_SQL = "(SELECT 'ssw_reader' = ANY (t.modules) FROM tenants t WHERE t.id = d.tenant_id)";

type Querier = { query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };

export async function tenantPlan(db: Querier, tenantId: string): Promise<TenantPlan> {
  const r = (await db.query(`SELECT t.device_limit, t.modules, ${DEVICES_USED_SQL("t.id")} AS used FROM tenants t WHERE t.id = $1`, [tenantId])).rows[0];
  return {
    deviceLimit: (r?.device_limit as number | null) ?? null,
    devicesUsed: (r?.used as number) ?? 0,
    modules: ((r?.modules as Module[]) ?? []).filter((m) => (MODULES as readonly string[]).includes(m)),
  };
}

/** Rotas de um módulo: a empresa da sessão precisa tê-lo contratado. Só atrás de `requireTenant`. */
export function requireModule(db: Querier, module: Module) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const r = await db.query("SELECT $2 = ANY (modules) AS on FROM tenants WHERE id = $1", [tenantOf(req), module]);
    if (r.rows[0]?.on !== true) {
      return reply.code(403).send({ error: "module_disabled", message: "Este recurso não faz parte do plano da empresa. Fale com a PStarX." });
    }
  };
}

/** Rotas da plataforma (PStarX): criar empresas, publicar o app do kiosk. */
export async function requirePlatform(req: FastifyRequest, reply: FastifyReply) {
  if (!req.admin?.platform) return reply.code(403).send({ error: "forbidden", message: "só a plataforma" });
}
