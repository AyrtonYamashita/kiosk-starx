"use client";

import { AnimateIcon } from "@animate-ui/react/icons";
import { LogOut } from "@/components/animate-ui/icons/log-out";
import { logout } from "@/lib/actions";

/** "Sair desta sessão" com o ícone animado (componente cliente: o formulário da action e o ícone hidratam juntos). */
export function LogoutButton({ className = "account-logout", label = "Sair desta sessão" }: { className?: string; label?: string }) {
  return (
    <form action={logout}>
      <AnimateIcon animateOnHover animateOnTap asChild>
        <button className={className}>
          <LogOut size={18} strokeWidth={1.75} aria-hidden /> {label}
        </button>
      </AnimateIcon>
    </form>
  );
}
