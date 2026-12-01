"use client";

/** <select> que envia o formulário em que está ao mudar (ex.: período em Colaboradores). */
export function AutoSubmitSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}
