import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { api, SESSION_COOKIE, type Me } from "@/lib/api";
import { PanelShell } from "@/components/PanelShell";
import { NotFoundView } from "@/components/NotFoundView";

export const metadata = { title: "Página não encontrada · Starx Kiosk" };

/** 404: com sessão, dentro da moldura do painel (menu lateral ou barra inferior); sem sessão, a mesma tela sem menu. */
export default async function NotFound() {
  let me: Me | null = null;
  if ((await cookies()).get(SESSION_COOKIE)?.value) {
    try {
      me = await api<Me>("/v1/admin/me");
    } catch (e) {
      unstable_rethrow(e); // sessão expirada: o redirect para o login segue normal
      me = null;
    }
  }
  if (!me) return <NotFoundView signedIn={false} />;
  return (
    <PanelShell me={me}>
      <NotFoundView signedIn />
    </PanelShell>
  );
}
