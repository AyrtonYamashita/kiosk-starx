import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { api, SESSION_COOKIE, type Me } from "@/lib/api";
import { hasModule } from "@/lib/plan";
import { AppShell } from "@/shell/AppShell";
import { NAV_COOKIE } from "@/shell/nav";
import { NotFoundView } from "./NotFoundView";

export const metadata = { title: "Página não encontrada · Sentinel MDM" };

/** 404 (Proto-404): com sessão, dentro da moldura do painel (menu lateral ou barra inferior); sem sessão, sozinha. */
export default async function NotFound() {
  const jar = await cookies();
  let me: Me | null = null;
  if (jar.get(SESSION_COOKIE)?.value) {
    try {
      me = await api<Me>("/v1/admin/me");
    } catch (e) {
      unstable_rethrow(e); // sessão expirada: o redirect para o login segue normal
      me = null;
    }
  }
  if (!me) return <NotFoundView home={null} />;
  const platformOnly = !me.tenant;
  // com a leitura do SSW o início é o Acompanhamento; sem ela, os Aparelhos
  const ops = !platformOnly && hasModule(me, "ssw_reader");
  return (
    <AppShell
      ctx={{ role: me.role, platformOnly, platform: me.platform, modules: me.plan?.modules ?? [] }}
      name={me.displayName ?? me.username}
      acting={me.acting && me.tenant ? { tenant: me.tenant.name } : null}
      collapsed={jar.get(NAV_COOKIE)?.value === "collapsed"}
    >
      <NotFoundView home={ops ? { href: "/operations", label: "Ir para o Acompanhamento" } : { href: "/", label: "Ir para Aparelhos" }} />
    </AppShell>
  );
}
