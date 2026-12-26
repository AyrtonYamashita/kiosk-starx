import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Logo, BrandSymbol, Loader } from "@/ds/brand/Brand";
import { Icon, ICON_NAMES, PROVISIONAL_ICON_NAMES } from "@/ds/icons/Icon";
import { ThemeSwitch } from "./ThemeSwitch";
import s from "./catalog.module.css";

export const metadata: Metadata = { title: "Catálogo · Sentinel MDM" };

/* Catálogo do design system, só no ambiente local: confere cada peça com os quadros do canvas. */

const COLORS: [string, string[]][] = [
  ["Superfícies", ["bg", "surface", "surface-raised", "surface-sunken", "hover"]],
  ["Texto e bordas", ["text", "text-muted", "text-disabled", "border", "border-control", "focus-ring"]],
  ["Marca", ["primary", "primary-hover", "primary-active", "primary-ink", "primary-soft", "secondary", "secondary-ink", "secondary-soft"]],
  ["Estado", ["success", "success-ink", "success-soft", "warning", "warning-ink", "warning-soft", "severity-3", "danger", "danger-ink", "danger-soft", "info", "info-ink", "info-soft"]],
];
const TYPE = ["display", "title-1", "title-2", "title-3", "metric", "body", "ui", "label", "caption", "mono"] as const;
const SAMPLE: Record<(typeof TYPE)[number], string> = {
  display: "Cargas em andamento",
  "title-1": "Relatórios",
  "title-2": "Erros mais comuns",
  "title-3": "Destaques dos colaboradores",
  metric: "1.284",
  body: "O coletor voltou a se comunicar às 14:32.",
  ui: "Aplicar filtros",
  label: "E-mail corporativo",
  caption: "Atualizado há 2 min",
  mono: "COL-0240 · 10.20.4.118",
};
const SPACE = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16];
const RADII = ["2", "4", "6", "8", "pill"];
const DURATIONS: [string, string][] = [
  ["press", "Escala .97 ao pressionar"],
  ["hover", "Hover de botões, linhas e itens"],
  ["toggle", "Chave, segmentado, abas"],
  ["panel", "Menu lateral, drawer, bottom sheet"],
  ["loader", "Ciclo do loader"],
];

function Side({ theme }: { theme: "light" | "dark" }) {
  return (
    <section data-theme={theme} className={s.side} aria-label={theme === "light" ? "Modo claro" : "Modo escuro"}>
      <span className={s.eyebrow}>{theme === "light" ? "Modo claro" : "Modo escuro"}</span>

      <h2 className={s.h2}>Marca</h2>
      <div className={s.card}>
        <div className={s.row}>
          <Logo variant="horizontal" height={40} />
          <Logo variant="compact" height={32} />
          <BrandSymbol size={48} label="Símbolo do Sentinel MDM" />
          <BrandSymbol size={24} />
          <BrandSymbol size={16} />
        </div>
        <div className={s.row}>
          <Logo variant="vertical" height={96} />
          <Logo variant="mono" height={32} />
        </div>
      </div>

      <h2 className={s.h2}>Loader do símbolo</h2>
      <div className={s.card}>
        <div className={s.row}>
          {[16, 20, 24, 32, 48, 64].map((n) => (
            <figure key={n} className={s.fig}>
              <Loader size={n} label={`Carregando, ${n} px`} />
              <figcaption className={s.caption}>{n}</figcaption>
            </figure>
          ))}
          {[16, 20, 24].map((n) => (
            <figure key={`m${n}`} className={s.fig} style={{ color: "var(--text)" }}>
              <Loader size={n} mono label={`Carregando, monocromático ${n} px`} />
              <figcaption className={s.caption}>mono {n}</figcaption>
            </figure>
          ))}
        </div>
      </div>

      <h2 className={s.h2}>Cores</h2>
      {COLORS.map(([group, names]) => (
        <div key={group} className={s.card}>
          <h3 className={s.h3}>{group}</h3>
          <div className={s.swatches}>
            {names.map((n) => (
              <div key={n} className={s.swatch}>
                <span className={s.chip} style={{ background: `var(--${n})` }} />
                <code className={s.code}>{n}</code>
              </div>
            ))}
          </div>
        </div>
      ))}

      <h2 className={s.h2}>Tipografia</h2>
      <div className={s.card}>
        {TYPE.map((t) => (
          <div key={t} className={s.typeRow}>
            <code className={s.code}>type.{t}</code>
            <span className={`t-${t}`}>{SAMPLE[t]}</span>
          </div>
        ))}
      </div>

      <h2 className={s.h2}>Espaço, raios e elevação</h2>
      <div className={s.card}>
        <div className={s.row}>
          {SPACE.map((n) => (
            <figure key={n} className={s.fig}>
              <span className={s.space} style={{ width: `var(--space-${n})`, height: `var(--space-${n})` }} />
              <figcaption className={s.caption}>space-{n}</figcaption>
            </figure>
          ))}
        </div>
        <div className={s.row}>
          {RADII.map((r) => (
            <figure key={r} className={s.fig}>
              <span className={s.radius} style={{ borderRadius: `var(--radius-${r})` }} />
              <figcaption className={s.caption}>radius-{r}</figcaption>
            </figure>
          ))}
        </div>
        <div className={s.row}>
          {[1, 2, 3].map((e) => (
            <figure key={e} className={s.fig}>
              <span className={s.elev} style={{ boxShadow: `var(--elevation-${e})` }} />
              <figcaption className={s.caption}>elevation-{e}</figcaption>
            </figure>
          ))}
        </div>
      </div>

      <h2 className={s.h2}>Movimento</h2>
      <div className={s.card}>
        {DURATIONS.map(([d, use]) => (
          <div key={d} className={s.typeRow}>
            <code className={s.code}>duration-{d}</code>
            <span className="t-body t-muted">{use}</span>
          </div>
        ))}
        <p className="t-caption t-muted">Curva cubic-bezier(.4,0,.2,1) em tudo. Com movimento reduzido, troca imediata.</p>
      </div>

      <h2 className={s.h2}>Ícones</h2>
      <div className={s.card}>
        <div className={s.icons}>
          {ICON_NAMES.map((n) => {
            const prov = PROVISIONAL_ICON_NAMES.includes(n);
            return (
              <figure key={n} className={`${s.icon} ${prov ? s.prov : ""}`}>
                <Icon name={n} size={24} />
                <figcaption className={s.caption}>{n}</figcaption>
              </figure>
            );
          })}
        </div>
        <p className="t-caption t-muted">Contorno tracejado: provisório (função existente sem desenho no canvas).</p>
      </div>
    </section>
  );
}

export default function CatalogPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className={s.page}>
      <header className={s.header}>
        <div>
          <span className={s.eyebrow}>Sentinel MDM · Design system</span>
          <h1 className="t-title-1">Fase 1 · Fundação</h1>
          <p className="t-body t-muted">Tokens, tipografia, marca, loader e ícones. Compare com os quadros das etapas 1 a 3 do canvas.</p>
          <p className="t-body"><Link href="/ds/componentes">Fase 2 · Componentes</Link></p>
        </div>
        <ThemeSwitch />
      </header>
      <div className={s.sides}>
        <Side theme="light" />
        <Side theme="dark" />
      </div>
    </main>
  );
}
