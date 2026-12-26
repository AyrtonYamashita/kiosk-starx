import { LoginForm } from "./LoginForm";
import s from "./login.module.css";

export const metadata = { title: "Entrar · Sentinel MDM" };

const NOTICE: Record<string, string> = {
  expirou: "A confirmação expirou. Entre de novo.",
  tentativas: "Muitos códigos errados. Entre de novo com a senha.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expirada?: string; etapa?: string; suspensa?: string }> }) {
  const { expirada, etapa, suspensa } = await searchParams;
  const notice = suspensa
    ? "Empresa suspensa. Fale com o suporte da PStarX."
    : etapa && NOTICE[etapa]
      ? NOTICE[etapa]
      : expirada
        ? "Sua sessão expirou. Entre de novo."
        : null;
  return (
    <div className={s.page}>
      <div className={s.head}>
        <h1 className={s.title}>Entrar no painel</h1>
        <p className={s.lead}>Gerencie coletores, perfis e versões do Kiosk.</p>
      </div>
      <LoginForm notice={notice} />
    </div>
  );
}
