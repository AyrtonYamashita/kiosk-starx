"use client";

import clsx from "clsx";
import { Tabs as RadixTabs } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { Icon, type IconName } from "../icons/Icon";
import s from "./Navigation.module.css";

/* Abas: setas do teclado trocam de aba (Radix), indicador de 3 px na cor primária, ativa em peso 600. */
export const Tabs = RadixTabs.Root;

export function TabList({
  flush,
  className,
  ...rest
}: ComponentProps<typeof RadixTabs.List> & { flush?: boolean }) {
  return (
    <RadixTabs.List
      className={clsx(s.list, flush && s.flush, className)}
      {...rest}
    />
  );
}

export function Tab({
  icon,
  count,
  children,
  className,
  ...rest
}: ComponentProps<typeof RadixTabs.Trigger> & {
  icon?: IconName;
  count?: ReactNode;
}) {
  return (
    <RadixTabs.Trigger className={clsx(s.trigger, className)} {...rest}>
      {icon && <Icon name={icon} size={16} />}
      {children}
      {count != null && <span className={s.count}>{count}</span>}
    </RadixTabs.Trigger>
  );
}

export function TabPanel({
  className,
  ...rest
}: ComponentProps<typeof RadixTabs.Content>) {
  return <RadixTabs.Content className={clsx(s.panel, className)} {...rest} />;
}

/* Chips de filtro */
export function Chips({ className, ...rest }: ComponentProps<"div">) {
  return <div className={clsx(s.chips, className)} {...rest} />;
}

/**
 * Chip de filtro. active: filtro aplicado (fundo e borda secundários, peso 600).
 * menu: abre opções (chevron). onRemove: botão de tirar o filtro ao lado.
 * Para alternar (ligado/desligado) passe pressed.
 */
export function Chip({
  active,
  pressed,
  icon,
  menu,
  onRemove,
  removeLabel,
  size = "md",
  children,
  className,
  ...rest
}: Omit<ComponentProps<"button">, "children"> & {
  active?: boolean;
  pressed?: boolean;
  icon?: IconName;
  menu?: boolean;
  onRemove?: () => void;
  removeLabel?: string;
  size?: "sm" | "md";
  children: ReactNode;
}) {
  const on = active ?? pressed;
  const chip = (
    <button
      type="button"
      aria-pressed={pressed}
      aria-haspopup={menu ? "menu" : undefined}
      className={clsx(s.chip, on && s.active, size === "sm" && s.sm, className)}
      {...rest}
    >
      {icon && <Icon name={icon} size={14} />}
      {children}
      {menu && <Icon name="seta-baixo" size={14} />}
    </button>
  );
  if (!onRemove) return chip;
  return (
    <span className={s.chipGroup}>
      {chip}
      <button
        type="button"
        className={s.remove}
        onClick={onRemove}
        aria-label={removeLabel ?? "Tirar filtro"}
        title={removeLabel ?? "Tirar filtro"}
      >
        <Icon name="fechar" size={14} />
      </button>
    </span>
  );
}

/** "Limpar" ao lado dos chips. */
export function ClearFilters({
  children = "Limpar",
  className,
  ...rest
}: ComponentProps<"button">) {
  return (
    <button type="button" className={clsx(s.clear, className)} {...rest}>
      {children}
    </button>
  );
}
