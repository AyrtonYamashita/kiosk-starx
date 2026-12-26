import type { SVGProps } from "react";
import { ICON_PATHS, type IconName as DrawnIcon } from "./paths";
import { PROVISIONAL_PATHS } from "./provisional";

export type IconName = DrawnIcon | keyof typeof PROVISIONAL_PATHS;

const ALL: Record<IconName, string> = { ...ICON_PATHS, ...PROVISIONAL_PATHS };

/** Tamanhos do DS-Tokens-tipo-espaco: 14 badges · 16 botões e menus · 18 campos e navegação · 20 cabeçalhos · 24 destaque. */
export type IconSize = 14 | 16 | 18 | 20 | 22 | 24 | 28;

type Props = Omit<SVGProps<SVGSVGElement>, "children" | "dangerouslySetInnerHTML"> & {
  name: IconName;
  size?: IconSize;
  /** Texto para leitor de tela. Sem ele o ícone é decorativo (aria-hidden). */
  label?: string;
};

/**
 * Ícone da família do Sentinel: contorno de 1,75 px em 24 px (2 px de 14 a 16 px), pontas arredondadas,
 * cor herdada do texto. O desenho vem do canvas (paths.ts, gerado) e é estático, por isso entra como marcação.
 */
export function Icon({ name, size = 20, label, strokeWidth, ...rest }: Props) {
  const stroke = strokeWidth ?? (size <= 16 ? 2 : 1.75);
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      {...rest}
      dangerouslySetInnerHTML={{ __html: ALL[name] }}
    />
  );
}

export const ICON_NAMES = Object.keys(ALL).sort() as IconName[];
export const PROVISIONAL_ICON_NAMES = Object.keys(PROVISIONAL_PATHS) as IconName[];
