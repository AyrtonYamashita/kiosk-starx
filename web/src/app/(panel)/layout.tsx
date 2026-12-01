import { api, type Me } from "@/lib/api";
import { PanelShell } from "@/components/PanelShell";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const me = await api<Me>("/v1/admin/me");
  return <PanelShell me={me}>{children}</PanelShell>;
}
