import { api, type Me, type OpsReport } from "@/lib/api";
import { ReportsView } from "./ReportsView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Relatórios · Sentinel MDM" };

const PERIODS = [7, 30, 90];

/**
 * Relatórios (Proto-Relatorios): resumo do período contra o anterior, destaques da equipe, erros, unidades, turnos,
 * tempo por colaborador e, em "Mais análises", movimento por hora, motivos de parada e coletores com mais erros.
 */
export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ days?: string; unit?: string }> }) {
  const sp = await searchParams;
  const days = PERIODS.includes(Number(sp.days)) ? Number(sp.days) : 30;
  const unit = (sp.unit ?? "").trim().slice(0, 80);
  const [r, me] = await Promise.all([
    api<OpsReport>(`/v1/admin/ops/reports?${new URLSearchParams({ days: String(days), ...(unit ? { branch: unit } : {}) })}`),
    api<Me>("/v1/admin/me"),
  ]);
  return <ReportsView r={r} unit={unit} admin={me.role === "admin"} />;
}
