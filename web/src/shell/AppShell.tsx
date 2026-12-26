"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  Avatar,
  BottomSheet,
  BrandSymbol,
  Button,
  Icon,
  Logo,
  SheetItem,
  ToastProvider,
  Tooltip,
  TooltipProvider,
} from "@/ds";
import { useInputModality } from "@/ds";
import { exitTenant, logout } from "@/lib/actions";
import { useMediaQuery } from "@/lib/client";
import {
  NAV_COOKIE,
  bottomTabs,
  quickActions,
  roleLabel,
  sideNav,
  type NavCtx,
  type NavItem,
} from "./nav";
import s from "./Shell.module.css";

type ShellProps = {
  ctx: NavCtx;
  name: string;
  /** suporte da plataforma dentro de uma empresa */
  acting: { tenant: string } | null;
  /** menu recolhido no desktop (cookie, para não piscar ao carregar) */
  collapsed: boolean;
  /** extras dentro dos provedores (avisos da operação ao vivo) */
  extras?: ReactNode;
  children: ReactNode;
};

/** Moldura do painel com sessão: menu lateral (desktop e tablet), barra inferior com o botão + (celular). */
export function AppShell({
  ctx,
  name,
  acting,
  collapsed: initial,
  extras,
  children,
}: ShellProps) {
  const path = usePathname();
  // o cookie manda (a volta de uma tela antiga pode trazer o valor antigo do servidor em cache)
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof document === "undefined") return initial;
    const m = document.cookie.match(new RegExp(`(?:^|; )${NAV_COOKIE}=(\\w+)`));
    return m ? m[1] === "collapsed" : initial;
  });
  const [overlay, setOverlay] = useState(false);
  const [quick, setQuick] = useState(false);

  const toggle = useCallback(() => {
    setCollapsed((c) => {
      document.cookie = `${NAV_COOKIE}=${c ? "open" : "collapsed"}; path=/; max-age=31536000; samesite=lax`;
      return !c;
    });
  }, []);

  // o menu por cima (tablet) e a folha do + fecham ao trocar de página (ajuste durante a renderização)
  const [seenPath, setSeenPath] = useState(path);
  if (seenPath !== path) {
    setSeenPath(path);
    setOverlay(false);
    setQuick(false);
  }
  useEffect(() => {
    if (!overlay) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOverlay(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [overlay]);

  useInputModality();
  const groups = useMemo(() => sideNav(ctx), [ctx]);
  const tabs = useMemo(() => bottomTabs(ctx), [ctx]);
  const actions = useMemo(() => quickActions(ctx), [ctx]);
  const role = roleLabel(ctx);

  return (
    <ToastProvider>
        <TooltipProvider>
          <div className={s.app} data-nav={collapsed ? "collapsed" : "open"}>
            <div className={s.sideSlot}>
              <Sidebar
                groups={groups}
                path={path}
                name={name}
                role={role}
                rail={collapsed}
                onToggle={toggle}
                onOpenOverlay={() => setOverlay(true)}
              />
            </div>
            {overlay && (
              <>
                <div
                  className={s.scrim}
                  onClick={() => setOverlay(false)}
                  aria-hidden="true"
                />
                <Sidebar
                  groups={groups}
                  path={path}
                  name={name}
                  role={role}
                  rail={false}
                  overlay
                  onToggle={() => setOverlay(false)}
                />
              </>
            )}

            <main className={s.main} id="conteudo">
              {acting && (
                <form action={exitTenant} className={s.acting} role="status">
                  <span>
                    Você está vendo a empresa <strong>{acting.tenant}</strong>{" "}
                    como suporte. Tudo o que fizer fica na auditoria dela.
                  </span>
                  <Button type="submit" variant="secondary" size="sm">
                    Sair da empresa
                  </Button>
                </form>
              )}
              {children}
            </main>

            <nav className={s.bottom} aria-label="Navegação principal">
              {withPlus(tabs, actions.length > 0).map((t) =>
                t === "plus" ? (
                  <div key="plus" className={s.tabCell}>
                    <button
                      type="button"
                      className={s.plus}
                      aria-label="Ações rápidas"
                      aria-haspopup="dialog"
                      onClick={() => setQuick(true)}
                    >
                      <Icon name="mais" size={24} />
                    </button>
                  </div>
                ) : (
                  <div key={t.href} className={s.tabCell}>
                    <Link
                      href={t.href}
                      className={s.tab}
                      aria-current={t.match(path) ? "page" : undefined}
                    >
                      <Icon name={t.icon} size={22} />
                      {t.label}
                    </Link>
                  </div>
                ),
              )}
            </nav>
            <BottomSheet
              open={quick}
              onOpenChange={setQuick}
              title="Ações rápidas"
            >
              {actions.map((a) => (
                <SheetItem key={a.href} icon={a.icon} href={a.href} tile>
                  {a.label}
                </SheetItem>
              ))}
            </BottomSheet>
            {extras}
          </div>
        </TooltipProvider>
    </ToastProvider>
  );
}

/** O + fica no meio da barra (com quatro abas: depois da segunda). */
function withPlus(tabs: NavItem[], plus: boolean): (NavItem | "plus")[] {
  if (!plus) return tabs;
  const at = Math.floor(tabs.length / 2);
  return [...tabs.slice(0, at), "plus", ...tabs.slice(at)];
}

function Sidebar({
  groups,
  path,
  name,
  role,
  rail,
  overlay,
  onToggle,
  onOpenOverlay,
}: {
  groups: ReturnType<typeof sideNav>;
  path: string;
  name: string;
  role: string;
  /** recolhido no desktop */
  rail: boolean;
  /** aberto por cima do conteúdo (tablet) */
  overlay?: boolean;
  onToggle: () => void;
  onOpenOverlay?: () => void;
}) {
  // no tablet o menu fica sempre recolhido; o botão abre a versão completa por cima
  const tablet = useMediaQuery("(min-width: 768px) and (max-width: 1024px)");
  const compact = !overlay && (rail || tablet);
  const tip = (label: string, node: ReactNode) =>
    compact ? (
      <Tooltip content={label} side="right">
        {node}
      </Tooltip>
    ) : (
      node
    );
  return (
    <aside
      className={`${s.side}${overlay ? ` ${s.overlay}` : ""}`}
      aria-label="Menu principal"
    >
      <div className={s.brandRow}>
        <Link
          href="/"
          className={s.brandLink}
          aria-label="Sentinel MDM, início"
        >
          <Logo height={28.8} className={s.logo} />
          {!overlay && <BrandSymbol size={28} className={s.symbol} />}
        </Link>
        {overlay ? (
          <button
            type="button"
            className={`${s.iconBtn} ${s.collapse}`}
            onClick={onToggle}
            aria-label="Fechar menu"
          >
            <Icon name="seta-esquerda" size={18} />
          </button>
        ) : (
          <>
            <button
              type="button"
              className={`${s.iconBtn} ${s.collapse} ${s.desktopOnly}`}
              onClick={onToggle}
              aria-label={rail ? "Expandir menu" : "Recolher menu"}
              aria-expanded={!rail}
            >
              <Icon name={rail ? "seta-direita" : "seta-esquerda"} size={18} />
            </button>
            <button
              type="button"
              className={`${s.iconBtn} ${s.collapse} ${s.tabletOnly}`}
              onClick={onOpenOverlay}
              aria-label="Abrir menu"
              aria-haspopup="true"
            >
              <Icon name="seta-direita" size={18} />
            </button>
          </>
        )}
      </div>

      <nav className={s.items} aria-label="Seções">
        {groups.map((g, gi) => (
          <div
            key={g.label ?? gi}
            className={s.group}
            role="group"
            aria-label={g.label ?? undefined}
          >
            {g.label && <div className={s.groupLabel}>{g.label}</div>}
            {g.items.map((i) => (
              <Fragment key={i.href}>
                {tip(
                  i.label,
                  <Link
                    href={i.href}
                    className={s.item}
                    aria-current={i.match(path) ? "page" : undefined}
                    aria-label={compact ? i.label : undefined}
                  >
                    <Icon name={i.icon} size={20} />
                    <span className={s.itemLabel}>{i.label}</span>
                  </Link>,
                )}
              </Fragment>
            ))}
          </div>
        ))}
      </nav>

      <div className={s.foot}>
        <div className={s.sep} />
        <div className={s.user}>
          <Avatar name={name} />
          <div className={s.userText}>
            <span className={s.userName}>{name}</span>
            <span className={s.userRole}>{role}</span>
          </div>
          <form action={logout} className={s.logout}>
            {tip(
              "Sair",
              <button type="submit" className={s.iconBtn} aria-label="Sair">
                <Icon name="sair" size={18} />
              </button>,
            )}
          </form>
        </div>
      </div>
    </aside>
  );
}
