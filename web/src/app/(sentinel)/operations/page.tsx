import { api, type OpsCard } from "@/lib/api";
import { LiveView } from "./LiveView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ao vivo · Sentinel MDM" };

/** Ao vivo (Proto-AoVivo): o estado inicial vem daqui; depois o canal ao vivo atualiza cada card. */
export default async function LivePage() {
  const { cards, serverTime } = await api<{ cards: OpsCard[]; serverTime: number }>("/v1/admin/ops/cards");
  return <LiveView initial={cards} initialServerTime={serverTime} />;
}
