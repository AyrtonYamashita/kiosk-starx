import { api, type Enrollment, type Me, type Profile, type Release } from "@/lib/api";
import { CreateEnrollment } from "./CreateEnrollment";
import { EnrollList } from "./EnrollList";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function EnrollPage({ searchParams }: { searchParams: Promise<{ lista?: string }> }) {
  // celular: "?lista=1" abre só a lista de códigos (canvas "Mobile-cadastro-lista")
  const onlyList = (await searchParams).lista === "1";
  const [{ enrollments, release }, { profiles }, me] = await Promise.all([
    api<{ enrollments: Enrollment[]; release: Release | null }>("/v1/admin/enrollments"),
    api<{ profiles: Profile[] }>("/v1/admin/profiles"),
    api<Me>("/v1/admin/me"),
  ]);
  const plan = me.plan;
  const full = !!plan && plan.deviceLimit !== null && plan.devicesUsed >= plan.deviceLimit;
  return (
    <div className={`stack enroll-page${onlyList ? " only-list" : ""}`}>
      <PageHeader title="Cadastro" aside={<span>Códigos para registrar aparelhos</span>} mobilePlain />
      {!release && <div className="alert warn">Nenhum APK publicado no servidor: o QR fica indisponível até publicar (deploy/README.md).</div>}
      {plan && plan.deviceLimit !== null && full && (
        // vagas do plano: no limite, o cadastro de um coletor novo é recusado (recadastrar um que já está aqui vale)
        <div className="alert warn">
          <span>
            Plano: <strong>{plan.devicesUsed}</strong> de <strong>{plan.deviceLimit}</strong> coletores em uso. Limite atingido: coletores novos não entram. Remova
            um coletor em Aparelhos ou fale com a PStarX para aumentar o plano.
          </span>
        </div>
      )}

      <section className="card stack enroll-new">
        <h2 className="card-title">Novo código</h2>
        <CreateEnrollment profiles={profiles.map((p) => ({ id: p.id, name: p.name }))} />
      </section>

      <EnrollList enrollments={enrollments} />
    </div>
  );
}
