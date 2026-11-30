/**
 * Plano da empresa (limite de coletores e módulos). Fora de lib/api.ts porque os componentes de cliente (menu,
 * formulários da plataforma) também usam: api.ts é só do servidor.
 */

/** Módulos além do kiosk/MDM (a base). */
export type TenantModule = "ssw_reader";
export const MODULE_LABEL: Record<TenantModule, string> = { ssw_reader: "Leitor SSW" };

export interface TenantPlan {
  /** null = sem limite */
  deviceLimit: number | null;
  devicesUsed: number;
  modules: TenantModule[];
}

export const hasModule = (me: { plan: TenantPlan | null }, m: TenantModule) => !!me.plan?.modules.includes(m);
