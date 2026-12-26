import { api, type Me, type MfaInfo, type PushInfo, type SessionInfo } from "@/lib/api";
import { privacyConfig } from "@/lib/privacy";
import { AccountView } from "./AccountView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Minha conta · Sentinel MDM" };

/** Minha conta (Proto-MinhaConta): perfil, senha, aparência, notificações, duas etapas, acessos e acessibilidade. */
export default async function AccountPage({ searchParams }: { searchParams: Promise<{ secao?: string }> }) {
  const { secao } = await searchParams;
  const [me, { sessions, idleHours }, mfa, push] = await Promise.all([
    api<Me>("/v1/admin/me"),
    api<{ sessions: SessionInfo[]; idleHours: number }>("/v1/admin/sessions"),
    api<MfaInfo>("/v1/admin/mfa"),
    // servidor sem notificações configuradas: a seção não aparece
    api<PushInfo>("/v1/admin/push").catch(() => null),
  ]);
  return (
    <AccountView
      me={me}
      sessions={sessions}
      idleHours={idleHours}
      mfa={mfa}
      push={push}
      section={secao}
      privacy={!!privacyConfig()}
    />
  );
}
