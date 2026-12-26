import type { ReactNode } from "react";
import s from "./account.module.css";

/** Linha de ajuste (Proto-MinhaConta): título e explicação à esquerda, controle à direita; no celular, um embaixo do outro. */
export function Row({ label, hint, children, wide }: { label: ReactNode; hint?: ReactNode; children?: ReactNode; wide?: boolean }) {
  return (
    <div className={s.row} data-wide={wide || undefined}>
      <div className={s.rowText}>
        <span className={s.rowLabel}>{label}</span>
        {hint && <span className={s.rowHint}>{hint}</span>}
      </div>
      {children !== undefined && <div className={s.rowControl}>{children}</div>}
    </div>
  );
}

/** Navegador e sistema a partir do user agent: "Chrome no Windows". */
export function browserName(ua: string | null): string {
  if (!ua) return "Navegador desconhecido";
  const b = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Navegador";
  const os = /Windows/.test(ua)
    ? "Windows"
    : /Android/.test(ua)
      ? "Android"
      : /iPhone|iPad/.test(ua)
        ? "iOS"
        : /Mac OS/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "";
  return os ? `${b} no ${os}` : b;
}

/** Título da seção dentro do card (h2), com explicação e ações à direita. */
export function SectionHead({ title, hint, actions, level = 2 }: { title: ReactNode; hint?: ReactNode; actions?: ReactNode; level?: 2 | 3 }) {
  const H = level === 2 ? "h2" : "h3";
  return (
    <div className={s.sectionHead} data-level={level}>
      <div className={s.sectionText}>
        <H className={s.sectionTitle}>{title}</H>
        {hint && <p className={s.sectionHint}>{hint}</p>}
      </div>
      {actions && <div className={s.sectionActions}>{actions}</div>}
    </div>
  );
}
