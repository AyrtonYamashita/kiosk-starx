import { notFound } from "next/navigation";
import { api, type AuthEvent, type Me, type PlatformTenant } from "@/lib/api";
import { CATS, PAGE_SIZE, platformAudit, type Cat } from "./audit";
import { PlatformView } from "./PlatformView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Empresas · Sentinel MDM" };

const serverNow = () => Date.now();

/** Plataforma (Proto-Tenant-Empresas): empresas cadastradas, edição, "entrar" para suporte e a auditoria paginada. */
export default async function PlatformPage({ searchParams }: { searchParams: Promise<{ pagina?: string; cat?: string; criada?: string }> }) {
  const me = await api<Me>("/v1/admin/me");
  if (!me.platform) notFound();
  const sp = await searchParams;
  const page = Math.max(1, Math.floor(Number(sp.pagina)) || 1);
  const cat: Cat = sp.cat && sp.cat in CATS ? (sp.cat as Cat) : "all";
  const q = new URLSearchParams({ page: String(page), size: String(PAGE_SIZE), ...(cat !== "all" ? { cat } : {}) });
  const [{ tenants }, audit] = await Promise.all([
    api<{ tenants: PlatformTenant[] }>("/v1/platform/tenants"),
    api<{ events: AuthEvent[]; total?: number }>(`/v1/platform/events?${q}`),
  ]);
  const names = new Map(tenants.map((t) => [t.id, t.name]));
  return (
    <PlatformView
      tenants={tenants}
      currentTenantId={me.tenant?.id ?? null}
      audit={platformAudit(audit.events, names)}
      auditTotal={typeof audit.total === "number" ? audit.total : audit.events.length}
      page={page}
      cat={cat}
      created={sp.criada?.slice(0, 80) ?? null}
      now={serverNow()}
    />
  );
}
