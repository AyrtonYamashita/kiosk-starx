"use client";

import { useTheme } from "next-themes";
import { AnimateIcon } from "@animate-ui/react/icons";
import { Sun } from "@/components/animate-ui/icons/sun";
import { Moon } from "@/components/animate-ui/icons/moon";
import { useHydrated } from "@/lib/client";

/*
  Alterna claro/escuro (botão de 44 px no cabeçalho das páginas e no login). O padrão segue o sistema
  (ThemeProvider defaultTheme="system"); "Sistema" volta a ser escolhido em Conta > Aparência.
*/
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = useHydrated() && resolvedTheme === "dark";
  return (
    <AnimateIcon animateOnHover animateOnTap asChild>
      <button
        type="button"
        className={`theme-toggle${className ? ` ${className}` : ""}`}
        aria-label={dark ? "Ativar modo claro" : "Ativar modo escuro"}
        title={dark ? "Modo claro" : "Modo escuro"}
        onClick={() => setTheme(dark ? "light" : "dark")}
      >
        {dark ? <Sun size={20} strokeWidth={1.75} aria-hidden /> : <Moon size={20} strokeWidth={1.75} aria-hidden />}
      </button>
    </AnimateIcon>
  );
}
