import type { ReactNode } from "react";
import { StarxSymbol } from "@/components/brand/Logo";
import { ThemeToggle } from "@/components/brand/ThemeToggle";

/*
  Cabeçalho de todas as páginas do painel: título (Space Grotesk), o que vem ao lado dele (contador, ícone de legenda,
  selo "ao vivo"), as ações da página e o alternador de tema no canto direito.
  No celular é também o cabeçalho da tela: símbolo, título de 22 px e o alternador; as ações descem para a linha de
  baixo, com largura total.
*/
export function PageHeader({
  title,
  aside,
  actions,
  sub,
  back,
  themeFirst,
  mobileInline,
  mobilePlain,
  mobileTitle,
}: {
  title: ReactNode;
  /** ao lado do título: contador, legenda, estado */
  aside?: ReactNode;
  /** botões da página (à direita no desktop; linha própria no celular) */
  actions?: ReactNode;
  /** linha de texto sob o título */
  sub?: ReactNode;
  /** link de voltar acima do título */
  back?: ReactNode;
  /** alternador de tema antes da ação principal (Aparelhos), em vez de no fim */
  themeFirst?: boolean;
  /** celular: só título e ações na mesma linha, sem símbolo nem tema (canvas "Mobile-perfis" e outras listas) */
  mobileInline?: boolean;
  /** celular: título sem símbolo nem tema, ações na linha de baixo (canvas "Mobile-colaboradores") */
  mobilePlain?: boolean;
  /** título mais curto no celular (ex.: "Ao vivo" no Acompanhamento, como na barra inferior) */
  mobileTitle?: ReactNode;
}) {
  return (
    <header className={`page-head${themeFirst ? " theme-first" : ""}${mobileInline ? " mobile-inline" : ""}${mobilePlain ? " mobile-plain" : ""}`}>
      <div className="page-head-main">
        {back && <div className="page-head-back">{back}</div>}
        <div className="page-head-title">
          <StarxSymbol size={30} className="page-head-symbol" />
          <h1>
            {mobileTitle ? (
              <>
                <span className="t-desk">{title}</span>
                <span className="t-mob">{mobileTitle}</span>
              </>
            ) : (
              title
            )}
          </h1>
          {aside && <div className="page-head-aside">{aside}</div>}
        </div>
        {sub && <p className="page-head-sub">{sub}</p>}
      </div>
      <ThemeToggle className="page-head-theme" />
      {actions && <div className="page-head-actions">{actions}</div>}
    </header>
  );
}
