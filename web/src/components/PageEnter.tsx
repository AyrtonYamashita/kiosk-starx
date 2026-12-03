"use client";

import { usePathname } from "next/navigation";

/**
 * Entrada de página leve: o conteúdo novo aparece com opacidade e 6 px de deslocamento (CSS, 180 ms), sem travar a
 * tela. Substitui a View Transition ("flow" do animate-ui), que fotografava a página inteira e animava desfoque:
 * a tela ficava congelada a cada troca, até ~0,6 s em máquinas mais fracas.
 */
export function PageEnter({ className, children }: { className?: string; children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className={`${className ?? ""} page-enter`}>
      {children}
    </div>
  );
}
