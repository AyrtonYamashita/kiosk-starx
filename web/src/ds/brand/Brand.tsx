import type { CSSProperties } from "react";
import { BRAND_ART } from "./art";
import styles from "./Loader.module.css";

type LogoVariant = "horizontal" | "vertical" | "compact" | "mono";

/**
 * Logotipo do Sentinel MDM (quadro "Logotipo e aplicações").
 * horizontal: padrão · vertical: telas amplas · compact (sem MDM): menu e cabeçalhos · mono: uma cor só.
 * Abaixo de 96 px de largura use compact; abaixo de 24 px, só o símbolo.
 */
export function Logo({ variant = "horizontal", height = 32, className, style }: { variant?: LogoVariant; height?: number; className?: string; style?: CSSProperties }) {
  const art = BRAND_ART[variant];
  const [, , w, h] = art.viewBox.split(" ").map(Number);
  return (
    <svg
      viewBox={art.viewBox}
      height={height}
      width={(height * w) / h}
      role="img"
      aria-label="Sentinel MDM"
      className={className}
      style={{ color: "var(--text)", ...style }}
      dangerouslySetInnerHTML={{ __html: withMdmInk(art.inner) }}
    />
  );
}

/** "MDM" do logotipo: verde-escuro no claro, verde da marca no escuro (o último preenchimento #18645C, depois do texto). */
function withMdmInk(inner: string) {
  const at = inner.lastIndexOf('fill="#18645C"');
  if (at < 0 || inner.indexOf("currentColor") > at) return inner;
  return inner.slice(0, at) + 'fill="var(--logo-mdm)"' + inner.slice(at + 15);
}

/** Símbolo: hexágono com a lente. Decorativo por padrão. */
export function BrandSymbol({ size = 32, label, className }: { size?: number; label?: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      dangerouslySetInnerHTML={{ __html: BRAND_ART.symbol.inner }}
    />
  );
}

/**
 * Loader do símbolo (quadro "Loader do símbolo"): o hexágono se desenha e se apaga pelo outro lado em 2,4 s,
 * a lente pulsa de 70% a 100% em 1,2 s. Use acima de 400 ms; listas usam skeleton, ações usam o botão em loading.
 * label={null}: decorativo (quem envolve já anuncia o carregamento, como o botão em loading).
 * mono: herda a cor do texto (botões, campos, notificações). Com movimento reduzido aparece parado e completo.
 */
export function Loader({ size = 24, label = "Carregando", mono = false, className }: { size?: number; label?: string | null; mono?: boolean; className?: string }) {
  // a versão monocromática do canvas tem traço 6, lente na cor do texto e não tem o ponto
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} {...(label === null ? { "aria-hidden": true } : { role: "status", "aria-label": label })} className={className}>
      <path className={styles.hex} pathLength={100} d="M32 5 L55.4 18.5 V45.5 L32 59 L8.6 45.5 V18.5 Z" fill="none" stroke={mono ? "currentColor" : "var(--primary)"} strokeWidth={mono ? 6 : 5.5} strokeLinejoin="round" />
      <circle className={styles.lens} cx="32" cy="32" r="12.5" fill={mono ? "currentColor" : "var(--secondary)"} />
      {!mono && <circle className={styles.dot} cx="36.5" cy="27.5" r="4" fill="var(--primary)" />}
    </svg>
  );
}
