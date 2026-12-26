import { notFound } from "next/navigation";
import { ApiError, api, type OpsDetail } from "@/lib/api";
import { LoadDetail } from "./LoadDetail";

export const dynamic = "force-dynamic";
export const metadata = { title: "Detalhe da carga · Sentinel MDM" };

/** Detalhe da carga (Proto-Detalhe): a carga aberta do coletor ou, com ?op=, uma carga escolhida em Cargas. */
export default async function LoadDetailPage({ params, searchParams }: { params: Promise<{ deviceId: string }>; searchParams: Promise<{ op?: string }> }) {
  const { deviceId } = await params;
  const { op } = await searchParams;
  let d: OpsDetail;
  try {
    d = await api<OpsDetail>(`/v1/admin/ops/devices/${encodeURIComponent(deviceId)}${op ? `?op=${encodeURIComponent(op)}` : ""}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  return <LoadDetail key={d.operation?.id ?? "none"} d={d} pinned={!!op} />;
}
