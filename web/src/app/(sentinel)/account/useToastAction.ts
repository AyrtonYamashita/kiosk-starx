"use client";

import { useActionState } from "react";
import { useToast } from "@/ds";
import type { FormState } from "@/lib/actions";

/** useActionState com aviso: deu certo -> `ok` (título e texto); deu errado -> o erro da API, em vermelho. */
export function useToastAction(
  action: (prev: FormState, form: FormData) => Promise<FormState>,
  ok: { title: string; message?: string },
  failTitle = "Não foi possível salvar",
) {
  const toast = useToast();
  return useActionState(async (prev: FormState, form: FormData) => {
    const r = await action(prev, form);
    if (r?.error) toast.show({ tone: "danger", title: failTitle, message: r.error });
    else if (r?.ok) toast.show({ tone: "success", title: ok.title, message: ok.message });
    return r;
  }, undefined);
}
