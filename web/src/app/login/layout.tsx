import Link from "next/link";
import { Logo } from "@/ds";
import { privacyConfig } from "@/lib/privacy";
import { LoginArt } from "./LoginArt";
import s from "./login.module.css";

const serverYear = () => new Date().getFullYear();

/**
 * Login do Sentinel MDM (Proto-Login): 50/50 no computador, com o formulário à esquerda e a ilustração à direita; no
 * celular a ilustração vira uma faixa no topo. Vale para a senha, o segundo passo e o bloqueio.
 */
export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={s.shell}>
      <div className={s.side}>
        <LoginArt className={s.art} />
      </div>
      <main className={s.main}>
        <Logo height={32} className={s.logo} />
        <div className={s.content}>{children}</div>
        <footer className={s.foot}>
          <nav aria-label="Links do rodapé" className={s.footLinks}>
            {privacyConfig() && <Link href="/privacidade">Privacidade</Link>}
          </nav>
          <span>© {serverYear()} Sentinel MDM</span>
        </footer>
      </main>
    </div>
  );
}
