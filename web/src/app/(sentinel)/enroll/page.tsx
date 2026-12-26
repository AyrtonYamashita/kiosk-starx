import { api, type Enrollment, type Me, type Profile, type Release } from "@/lib/api";
import { EnrollView, type Method } from "./EnrollView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cadastrar aparelho · Sentinel MDM" };

const METHODS: Method[] = ["codigo", "usb", "qr"];

/**
 * Cadastrar aparelho (Proto-Cadastro): código, cabo USB ou QR Code, e a lista dos códigos criados.
 * ?metodo= abre uma das abas; ?codigo=<id> abre os detalhes de um código (o antigo /enroll/<id>).
 */
export default async function EnrollPage({ searchParams }: { searchParams: Promise<{ metodo?: string; codigo?: string; lista?: string }> }) {
  const sp = await searchParams;
  const [{ enrollments, release }, { profiles }, me] = await Promise.all([
    api<{ enrollments: Enrollment[]; release: Release | null }>("/v1/admin/enrollments"),
    api<{ profiles: Profile[] }>("/v1/admin/profiles"),
    api<Me>("/v1/admin/me"),
  ]);
  const plan = me.plan;
  return (
    <EnrollView
      enrollments={enrollments}
      release={release}
      profiles={profiles.map((p) => ({ id: p.id, name: p.name }))}
      planFull={!!plan && plan.deviceLimit !== null && plan.devicesUsed >= plan.deviceLimit ? { used: plan.devicesUsed, limit: plan.deviceLimit } : null}
      method={METHODS.find((m) => m === sp.metodo) ?? "codigo"}
      openCode={sp.codigo ?? null}
      mobileList={sp.lista === "1"}
    />
  );
}
