import Link from "next/link";
import clsx from "clsx";
import type { ComponentProps, ReactNode } from "react";
import { Icon, type IconName } from "../icons/Icon";
import { Loader } from "../brand/Brand";
import s from "./Button.module.css";

export type ButtonVariant = "primary" | "secondary" | "tertiary" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

type Common = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** ícone antes do texto */
  icon?: IconName;
  /** ícone depois do texto (seta, chevron) */
  iconEnd?: IconName;
  /** botão só com ícone: exige `label` para o leitor de tela */
  iconOnly?: boolean;
  label?: string;
  loading?: boolean;
  block?: boolean;
  children?: ReactNode;
};

function classes(
  { variant = "primary", size = "md", iconOnly, loading, block }: Common,
  extra?: string,
) {
  return clsx(
    s.button,
    s[variant],
    size !== "md" && s[size],
    iconOnly && s.iconOnly,
    loading && s.loading,
    block && s.block,
    extra,
  );
}

function Content({
  icon,
  iconEnd,
  iconOnly,
  size = "md",
  loading,
  children,
}: Common) {
  const px = size === "lg" ? 20 : 16;
  return (
    <>
      {icon && (
        <Icon name={icon} size={iconOnly ? (size === "sm" ? 16 : 20) : px} />
      )}
      {!iconOnly && children != null && <span>{children}</span>}
      {iconEnd && <Icon name={iconEnd} size={px} />}
      {loading && <Loader mono size={18} label={null} className={s.spinner} />}
    </>
  );
}

/** Botão do design system. Só um primário por área. */
export function Button({
  variant,
  size,
  icon,
  iconEnd,
  iconOnly,
  label,
  loading,
  block,
  children,
  className,
  disabled,
  type = "button",
  ...rest
}: Common & Omit<ComponentProps<"button">, "children">) {
  const c = {
    variant,
    size,
    icon,
    iconEnd,
    iconOnly,
    label,
    loading,
    block,
    children,
  };
  return (
    <button
      type={type}
      className={classes(c, className)}
      disabled={disabled}
      aria-busy={loading || undefined}
      aria-label={iconOnly ? label : rest["aria-label"]}
      title={iconOnly ? label : rest.title}
      {...rest}
      onClick={loading ? undefined : rest.onClick}
    >
      <Content {...c} />
    </button>
  );
}

/** Link com cara de botão (navegação). */
export function ButtonLink({
  variant,
  size,
  icon,
  iconEnd,
  iconOnly,
  label,
  block,
  children,
  className,
  ...rest
}: Common & Omit<ComponentProps<typeof Link>, "children">) {
  const c = { variant, size, icon, iconEnd, iconOnly, label, block, children };
  return (
    <Link
      className={classes(c, className)}
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
      {...rest}
    >
      <Content {...c} />
    </Link>
  );
}
