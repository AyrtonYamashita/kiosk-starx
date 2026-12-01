"use client";

import { useConfirm, type ConfirmOptions } from "@/components/ConfirmDialog";

/** Formulário (Server Action) que pede confirmação antes de enviar: Encerrar sessão, Desbloquear etc. */
export function ConfirmForm({
  action,
  confirm,
  className,
  children,
}: {
  action: (form: FormData) => void | Promise<void>;
  confirm: ConfirmOptions;
  className?: string;
  children: React.ReactNode;
}) {
  const ask = useConfirm();
  return (
    <form action={action} className={className} onSubmit={(e) => ask.submit(e, confirm)}>
      {children}
    </form>
  );
}
