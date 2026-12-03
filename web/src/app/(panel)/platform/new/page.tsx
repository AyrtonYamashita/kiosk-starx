import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { api, type Me } from "@/lib/api";
import { CreateTenantForm } from "../TenantForms";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

/** Empresa nova com o plano e o primeiro administrador (só a plataforma). */
export default async function NewTenantPage() {
  const me = await api<Me>("/v1/admin/me");
  if (!me.platform) notFound();
  return (
    <div className="stack">
      <Link href="/platform" className="muted" transitionTypes={["nav-back"]}>
        ← Empresas
      </Link>
      <PageHeader title="Nova empresa" />
      <section className="card stack">
        <CreateTenantForm />
      </section>
    </div>
  );
}
