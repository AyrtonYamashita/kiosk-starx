"use client";

import { useRouter } from "next/navigation";
import { LabelSelect } from "@/components/LabelSelect";

/**
 * Situação no celular (canvas "Mobile-cargas"): "Situação: Todas" no lugar dos chips. Cada opção é a mesma URL do
 * chip correspondente; trocar a opção navega para ela.
 */
export function SituacaoSelect({ options }: { options: { label: string; href: string; on: boolean }[] }) {
  const router = useRouter();
  const current = options.find((o) => o.on) ?? options[0];
  return <LabelSelect label="Situação" value={current.href} options={options.map((o) => ({ value: o.href, label: o.label }))} onChange={(href) => router.push(href)} />;
}
