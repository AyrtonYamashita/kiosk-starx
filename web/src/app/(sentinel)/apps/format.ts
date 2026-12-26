import { TZ } from "@/lib/format";

export const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });

/** Tamanho de APK: KB abaixo de 1 MB, senão MB com uma casa ("18,4 MB"). */
export function size(n: number) {
  if (n < 1_048_576) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / 1_048_576).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;
}
