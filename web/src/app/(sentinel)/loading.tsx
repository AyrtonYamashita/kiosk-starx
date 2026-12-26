import { Skeleton, TableSkeleton } from "@/ds";

/** Enquanto a página busca os dados: título e tabela no lugar, para o clique responder na hora. */
export default function Loading() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "12px 4px 0" }}>
      <Skeleton width={260} height={28} />
      <Skeleton width={180} height={14} />
      <TableSkeleton rows={8} columns={6} />
    </div>
  );
}
