import { redirect } from "next/navigation";

/** Endereço antigo dos detalhes de um código: agora abre o painel lateral na tela de cadastro. */
export default async function EnrollmentRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/enroll?codigo=${encodeURIComponent(id)}`);
}
