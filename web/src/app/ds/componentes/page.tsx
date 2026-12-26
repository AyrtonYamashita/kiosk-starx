import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ThemeSwitch } from "../ThemeSwitch";
import { Showcase } from "./Showcase";
import s from "../catalog.module.css";

export const metadata: Metadata = { title: "Componentes · Sentinel MDM" };

/* Catálogo dos componentes, só no ambiente local. Os dados aqui são exemplos do catálogo, não do produto. */
export default function ComponentsPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className={s.page}>
      <header className={s.header}>
        <div>
          <span className={s.eyebrow}>Sentinel MDM · Design system</span>
          <h1 className="t-title-1">Fase 2 · Componentes</h1>
          <p className="t-body t-muted">
            Compare com os quadros DS-Botoes-campos, DS-Controles, DS-Dados e DS-Sobreposicao. Menus, modais e notificações abrem no tema do
            seletor ao lado. <Link href="/ds">Voltar à fundação</Link>
          </p>
        </div>
        <ThemeSwitch />
      </header>
      <div className={s.sides}>
        <Showcase theme="light" />
        <Showcase theme="dark" />
      </div>
    </main>
  );
}
