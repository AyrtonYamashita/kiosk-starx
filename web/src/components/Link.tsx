import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * Link das telas do painel sem pré-carregamento: as páginas são dinâmicas (dados ao vivo), então cada link visível
 * numa tabela virava uma chamada ao servidor só por aparecer na tela — dezenas por página, competindo com a navegação.
 * O menu lateral usa o next/link direto (poucos links; pré-carrega só o esqueleto de carregamento).
 */
export default function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={false} {...props} />;
}
