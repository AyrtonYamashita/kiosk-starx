import Link from "next/link";
import { notFound } from "next/navigation";
import { api, type Me } from "@/lib/api";
import { CreateTenantForm } from "../TenantForms";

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
      <h1>Nova empresa</h1>
      <section className="card stack">
        <CreateTenantForm />
      </section>
    </div>
  );
}
