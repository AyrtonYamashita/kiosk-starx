import { cookies } from "next/headers";
import { api, type Me } from "@/lib/api";
import { hasModule } from "@/lib/plan";
import { OpsStreamProvider } from "@/lib/useOpsStream";
import { OpsNotifications } from "@/components/OpsNotifications";
import { AppShell } from "@/shell/AppShell";
import { NAV_COOKIE } from "@/shell/nav";

/*
  Telas já refeitas no Sentinel MDM. Os endereços são os mesmos de antes: cada tela sai do grupo (panel), que ainda
  usa a moldura antiga, e entra aqui quando é refeita. Na limpeza final o grupo (panel) deixa de existir.
*/
export default async function SentinelLayout({ children }: { children: React.ReactNode }) {
  const [me, jar] = await Promise.all([api<Me>("/v1/admin/me"), cookies()]);
  const platformOnly = !me.tenant;
  // conexão ao vivo e avisos da operação: só com a leitura do SSW no plano da empresa
  const ops = !platformOnly && hasModule(me, "ssw_reader");
  return (
    <OpsStreamProvider enabled={ops}>
      <AppShell
        ctx={{ role: me.role, platformOnly, platform: me.platform, modules: me.plan?.modules ?? [] }}
        name={me.displayName ?? me.username}
        acting={me.acting && me.tenant ? { tenant: me.tenant.name } : null}
        collapsed={jar.get(NAV_COOKIE)?.value === "collapsed"}
        extras={ops ? <OpsNotifications /> : null}
      >
        {children}
      </AppShell>
    </OpsStreamProvider>
  );
}
