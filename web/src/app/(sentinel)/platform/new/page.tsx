import { notFound } from "next/navigation";
import { ButtonLink, PageHeader } from "@/ds";
import { api, type Me } from "@/lib/api";
import { CreateTenantForm } from "../TenantForms";
import s from "../platform.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cadastrar empresa · Sentinel MDM" };

/** Empresa nova com o plano e o primeiro administrador (só a plataforma). */
export default async function NewTenantPage() {
  const me = await api<Me>("/v1/admin/me");
  if (!me.platform) notFound();
  return (
    <div className={s.page}>
      <div>
        <ButtonLink href="/platform" variant="tertiary" size="sm" icon="seta-esquerda">
          Empresas
        </ButtonLink>
      </div>
      <PageHeader title="Cadastrar nova empresa" subtitle="A empresa começa ativa, com o plano e o primeiro administrador" />
      <div className={`${s.card} ${s.newCard}`}>
        <CreateTenantForm />
      </div>
    </div>
  );
}
