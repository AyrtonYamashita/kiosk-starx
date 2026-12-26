"use client";

import { usePathname, useRouter } from "next/navigation";
import { Button, ButtonLink, Logo } from "@/ds";
import { NotFoundArt } from "./NotFoundArt";
import s from "./not-found.module.css";

/**
 * Conteúdo da 404 (Proto-404): ilustração, "404", mensagem, o endereço pedido em mono e as ações. Com sessão vai dentro
 * da moldura do painel; sem sessão fica sozinha, com o logo, e a ação principal é Entrar.
 */
export function NotFoundView({ home }: { home: { href: string; label: string } | null }) {
  const path = usePathname();
  const router = useRouter();
  const back = () => (window.history.length > 1 ? router.back() : router.push(home?.href ?? "/login"));
  return (
    <div className={home ? s.page : `${s.page} ${s.bare}`}>
      {!home && (
        <header className={s.top}>
          <Logo />
        </header>
      )}
      <div className={s.body}>
        <NotFoundArt />
        <p className={s.code} aria-hidden="true">
          404
        </p>
        <h1 className={s.title}>
          <span className="sr-only">Erro 404: </span>Essa carga não está por aqui
        </h1>
        <p className={s.text}>Não encontramos a página que você procurou. Ela pode ter mudado de lugar ou o endereço está incorreto.</p>
        <div className={s.asked}>
          <span className={s.askedLabel}>Endereço pedido</span>
          <code className={s.path}>{path}</code>
        </div>
        <div className={s.actions}>
          {home ? (
            <ButtonLink href={home.href} size="lg">{home.label}</ButtonLink>
          ) : (
            <ButtonLink href="/login" size="lg">
              Entrar
            </ButtonLink>
          )}
          <Button variant="secondary" size="lg" onClick={back}>
            Voltar
          </Button>
        </div>
      </div>
    </div>
  );
}
