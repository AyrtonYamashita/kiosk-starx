import { api, type Collaborator } from "@/lib/api";
import { CollaboratorsView } from "./CollaboratorsView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Colaboradores · Sentinel MDM" };

const PERIODS = [7, 30, 90];
/** hora do servidor do painel: "hoje" e "ontem" iguais no servidor e no navegador */
const serverNow = () => Date.now();

/**
 * Colaboradores (Proto-Colaboradores): usuários do SSW no período, com cargas, volumes, score de assertividade
 * (aceitas ÷ aceitas + recusadas), tendência contra o período anterior, coletor mais usado e última carga.
 */
export default async function CollaboratorsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const sp = await searchParams;
  const days = PERIODS.includes(Number(sp.days)) ? Number(sp.days) : 30;
  const data = await api<{ days: number; collaborators: Collaborator[] }>(`/v1/admin/ops/collaborators?days=${days}`);
  return <CollaboratorsView days={days} list={data.collaborators} serverTime={serverNow()} />;
}
