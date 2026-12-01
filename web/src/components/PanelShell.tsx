import type { Me } from "@/lib/api";
import { hasModule } from "@/lib/plan";
import { Sidebar, TabBar } from "@/components/Nav";
import { PageTransition } from "@/components/animate-ui/components/page-transition";
import { OpsNotifications } from "@/components/OpsNotifications";
import { OpsStreamProvider } from "@/lib/useOpsStream";
import { ConfirmProvider } from "@/components/ConfirmDialog";
import { ToastProvider } from "@/components/Toasts";
import { exitTenant } from "@/lib/actions";

/** Moldura do painel com sessão: menu lateral (desktop), barra inferior (celular), avisos e confirmações. */
export function PanelShell({ me, children }: { me: Me; children: React.ReactNode }) {
  // usuário da plataforma (sem empresa): só Apps (app do kiosk) e Conta, sem a conexão ao vivo
  const platformOnly = !me.tenant;
  // conexão ao vivo e avisos da operação: só com a leitura do SSW no plano da empresa
  const ops = !platformOnly && hasModule(me, "ssw_reader");
  const modules = me.plan?.modules ?? [];
  return (
    <OpsStreamProvider enabled={ops}>
      <ToastProvider>
        <ConfirmProvider>
          <div className="shell">
            <Sidebar username={me.displayName ?? me.username} role={me.role} platformOnly={platformOnly} platform={me.platform} modules={modules} />
            <main className="main">
              {me.acting && me.tenant && (
                // suporte: a plataforma está vendo uma empresa (fica na auditoria das duas)
                <form action={exitTenant} className="alert warn row acting-banner">
                  <span>
                    Você está vendo a empresa <strong>{me.tenant.name}</strong> como suporte. Tudo o que fizer fica na auditoria dela.
                  </span>
                  <button>Sair da empresa</button>
                </form>
              )}
              <PageTransition effect="flow" className="page">
                {children}
              </PageTransition>
            </main>
            <TabBar role={me.role} platformOnly={platformOnly} platform={me.platform} modules={modules} />
            {ops && <OpsNotifications />}
          </div>
        </ConfirmProvider>
      </ToastProvider>
    </OpsStreamProvider>
  );
}
