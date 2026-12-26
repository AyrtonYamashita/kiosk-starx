"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ButtonLink, EmptyState, PageHeader, Table, Td, Th, Tr } from "@/ds";
import type { Profile } from "@/lib/api";
import { TZ } from "@/lib/format";
import { ModeBadge } from "./mode";
import s from "./profiles.module.css";

const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });
const devicesLabel = (n: number) => `${n} ${n === 1 ? "aparelho" : "aparelhos"}`;

/** Lista de perfis (Proto-Perfis): tabela no desktop e no tablet, cartões no celular. Um perfil abre a configuração. */
export function ProfileList({ profiles }: { profiles: Profile[] }) {
  const router = useRouter();
  return (
    <div className={s.page}>
      <PageHeader
        title="Perfis"
        subtitle="Configurações aplicadas aos aparelhos"
        actions={
          <ButtonLink href="/profiles/new" icon="mais">
            Novo perfil
          </ButtonLink>
        }
        mobileActions={
          <ButtonLink href="/profiles/new" icon="mais">
            Novo
          </ButtonLink>
        }
      />

      {profiles.length === 0 ? (
        <div className={s.emptyCard}>
          <EmptyState
            icon="configuracoes"
            title="Nenhum perfil ainda"
            center
            action={
              <ButtonLink href="/profiles/new" icon="mais">
                Novo perfil
              </ButtonLink>
            }
          >
            Um perfil é a configuração do kiosk aplicada a vários aparelhos. Ao salvar, os aparelhos dele recebem a
            configuração no próximo contato.
          </EmptyState>
        </div>
      ) : (
        <>
          <Table caption="Perfis" frameClassName={s.tableFrame}>
            <thead>
              <tr>
                <Th>Perfil</Th>
                <Th className={s.colMode}>Modo</Th>
                <Th className={s.colNum}>Aparelhos</Th>
                <Th className={s.colDate}>Criado em</Th>
                <Th className={s.colDate}>Atualizado em</Th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((p) => (
                <Tr key={p.id} interactive onClick={() => router.push(`/profiles/${p.id}`)}>
                  <Td strong truncate>
                    <Link href={`/profiles/${p.id}`} className={s.rowLink} onClick={(e) => e.stopPropagation()}>
                      {p.name}
                    </Link>
                  </Td>
                  <Td>
                    <ModeBadge config={p.config} />
                  </Td>
                  <Td>{p.devices ?? 0}</Td>
                  <Td muted>{day(p.createdAt)}</Td>
                  <Td muted>{day(p.updatedAt)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>

          <ul className={s.cards} aria-label="Perfis">
            {profiles.map((p) => (
              <li key={p.id}>
                <Link href={`/profiles/${p.id}`} className={s.card}>
                  <span className={s.cardTop}>
                    <strong className={s.cardName}>{p.name}</strong>
                    <ModeBadge config={p.config} />
                  </span>
                  <span className={s.cardRow}>
                    <span>{devicesLabel(p.devices ?? 0)}</span>
                    <span>Atualizado {day(p.updatedAt)}</span>
                  </span>
                  <span className={s.cardRow}>
                    <span>Criado em {day(p.createdAt)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
