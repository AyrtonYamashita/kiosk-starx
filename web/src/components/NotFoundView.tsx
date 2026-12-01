"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { NotFoundIllustration } from "@/components/brand/NotFoundIllustration";
import { StarxLogo } from "@/components/brand/Logo";
import { ThemeToggle } from "@/components/brand/ThemeToggle";
import { House, LogIn } from "lucide-react";

/**
 * Conteúdo da página 404: ilustração animada, "404", "Página não encontrada", o endereço pedido em mono e os botões.
 * Com sessão vai dentro da moldura do painel (menu sem item ativo); sem sessão, sozinha, com o botão levando ao Entrar.
 */
export function NotFoundView({ signedIn }: { signedIn: boolean }) {
  const path = usePathname();
  const router = useRouter();
  const back = () => (window.history.length > 1 ? router.back() : router.push(signedIn ? "/operations" : "/login"));
  return (
    <div className={`not-found${signedIn ? "" : " bare"}`}>
      {signedIn ? (
        <ThemeToggle className="not-found-theme" />
      ) : (
        <header className="not-found-top">
          <StarxLogo size={28} />
          <ThemeToggle />
        </header>
      )}
      <div className="not-found-art">
        <NotFoundIllustration />
      </div>
      <p className="not-found-code" aria-hidden>
        404
      </p>
      <h1>Página não encontrada</h1>
      <p className="not-found-text">O endereço não existe ou foi movido. Confira se digitou certo ou volte para o início.</p>
      <code className="not-found-path">{path}</code>
      <div className="not-found-actions">
        <Link href={signedIn ? "/operations" : "/login"} className="button primary">
          {signedIn ? <House size={18} strokeWidth={1.75} aria-hidden /> : <LogIn size={18} strokeWidth={1.75} aria-hidden />}
          {signedIn ? "Ir para o Acompanhamento" : "Entrar"}
        </Link>
        <button type="button" onClick={back}>
          Voltar
        </button>
      </div>
    </div>
  );
}
