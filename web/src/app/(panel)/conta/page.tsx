import { api, type Me } from "@/lib/api";
import { AccountMenu } from "@/components/Nav";
import { PageHeader } from "@/components/PageHeader";

export const metadata = { title: "Conta · Starx Kiosk" };

/** Tela Conta do celular (aba da barra inferior): o que não cabe na barra, mais "Minha conta" e Sair. */
export default async function AccountMenuPage() {
  const me = await api<Me>("/v1/admin/me");
  return (
    <div className="stack">
      <PageHeader title="Conta" />
      <AccountMenu
        username={me.displayName ?? me.username}
        role={me.role}
        platformOnly={!me.tenant}
        platform={me.platform}
        modules={me.plan?.modules ?? []}
      />
    </div>
  );
}
