"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from "react";
import { ChevronDown, ChevronRight, PanelLeftClose, PanelLeftOpen, Plus, Radio, Search, Users, X } from "lucide-react";
import { TriangleAlert } from "@/components/animate-ui/icons/triangle-alert";
import { AnimateIcon } from "@animate-ui/react/icons";
import { Activity } from "@/components/animate-ui/icons/activity";
import { Truck } from "@/components/animate-ui/icons/truck";
import { LogOut } from "@/components/animate-ui/icons/log-out";
import { QrCode } from "@/components/animate-ui/icons/qr-code";
import { Smartphone } from "@/components/animate-ui/icons/smartphone";
import { UserRound } from "@/components/animate-ui/icons/user-round";
import { Layers } from "@/components/animate-ui/icons/layers";
import { AnimatedIcon } from "@/components/brand/AnimatedIcon";
import { StarxLogo, StarxSymbol } from "@/components/brand/Logo";
import { logout } from "@/lib/actions";
import type { TenantModule } from "@/lib/plan";

type Icon = ComponentType<{ size?: number; strokeWidth?: number; "aria-hidden"?: boolean }>;
type Role = "admin" | "operator";
type Ctx = { role: Role; platformOnly: boolean; platform: boolean; modules: readonly TenantModule[] };

type Leaf = { href: string; label: string; match: (p: string) => boolean; adminOnly?: boolean; module?: TenantModule; platformOk?: boolean };
type Entry = Leaf & { icon: Icon; platform?: boolean; children?: Leaf[] };

const isOpsLive = (p: string) => p === "/operations" || (p.startsWith("/operations/") && !p.startsWith("/operations/erros") && !p.startsWith("/operations/codigo"));

/** Menu do pedido de marca: Acompanhamento (Cargas, Erros, Colaboradores, Consultar carga, Relatórios) · Aparelhos · Cadastro (Apps, Perfis) · Conta (Usuários, Privacidade). */
const NAV: Entry[] = [
  { href: "/platform", label: "Empresas", icon: Layers, match: (p) => p.startsWith("/platform"), platform: true, platformOk: true },
  {
    href: "/operations",
    label: "Acompanhamento",
    icon: Activity,
    match: isOpsLive,
    module: "ssw_reader",
    children: [
      { href: "/cargas", label: "Cargas", match: (p) => p.startsWith("/cargas"), module: "ssw_reader" },
      { href: "/operations/erros", label: "Erros de bipagem", match: (p) => p.startsWith("/operations/erros"), module: "ssw_reader" },
      { href: "/colaboradores", label: "Colaboradores", match: (p) => p.startsWith("/colaboradores"), module: "ssw_reader" },
      { href: "/operations/codigo", label: "Consultar carga", match: (p) => p.startsWith("/operations/codigo"), module: "ssw_reader" },
      { href: "/reports", label: "Relatórios", match: (p) => p.startsWith("/reports"), module: "ssw_reader" },
    ],
  },
  { href: "/", label: "Aparelhos", icon: Smartphone, match: (p) => p === "/" || p.startsWith("/devices") },
  {
    href: "/enroll",
    label: "Cadastro",
    icon: QrCode,
    match: (p) => p.startsWith("/enroll"),
    children: [
      { href: "/apps", label: "Apps", match: (p) => p.startsWith("/apps"), platformOk: true },
      { href: "/profiles", label: "Perfis", match: (p) => p.startsWith("/profiles") },
    ],
  },
  {
    href: "/account",
    label: "Conta",
    icon: UserRound,
    match: (p) => p.startsWith("/account"),
    platformOk: true,
    children: [
      { href: "/users", label: "Usuários", match: (p) => p.startsWith("/users"), adminOnly: true },
      { href: "/titulares", label: "Privacidade", match: (p) => p.startsWith("/titulares"), adminOnly: true },
    ],
  },
];

function allowed(l: Leaf & { platform?: boolean }, c: Ctx) {
  return (
    (!l.platform || c.platform) &&
    (!l.adminOnly || c.role === "admin") &&
    (!l.module || c.modules.includes(l.module)) &&
    (!c.platformOnly || !!l.platformOk)
  );
}

/** Itens visíveis para o papel, o plano e o tipo de usuário. Grupo cujo topo não vale mas tem filhos visíveis: os filhos sobem de nível. */
function navFor(c: Ctx): Entry[] {
  const out: Entry[] = [];
  for (const e of NAV) {
    const kids = (e.children ?? []).filter((k) => allowed(k, c));
    if (allowed(e, c)) out.push({ ...e, children: kids.length ? kids : undefined });
    else for (const k of kids) out.push({ ...k, icon: e.icon });
  }
  return out;
}

const active = (e: Entry, p: string) => e.match(p) || !!e.children?.some((k) => k.match(p));

function initials(name: string) {
  return name.slice(0, 2).toUpperCase();
}

/* ------------------------------------------------------------------ preferência recolhido/expandido */

const navKey = (user: string) => `starx.nav.collapsed.${user}`;
/** Telas que abrem com o menu recolhido (mapa do aparelho e lista com painel de filtros). */
/**
 * Padrão do canvas: o menu aparece expandido em Aparelhos e no Acompanhamento ao vivo e recolhido nas demais telas
 * (e sempre na página do aparelho, por causa do mapa). Se o usuário escolheu (botão de recolher), vale a escolha dele.
 */
const collapsedByDefault = (p: string) => !(p === "/operations" || p === "/operations/codigo");

/**
 * Uma tela pode pedir o menu recolhido enquanto mostra um painel ao lado dele (ex.: filtros de Aparelhos):
 * window.dispatchEvent(new CustomEvent(NAV_EVENT, { detail: true })) recolhe; detail null volta ao normal.
 */
export const NAV_EVENT = "starx:nav-collapse";

function readPref(user: string): boolean | null {
  try {
    const v = localStorage.getItem(navKey(user));
    return v === null ? null : v === "1";
  } catch {
    return null;
  }
}
const PREF_EVENT = "starx-nav-pref";
function writePref(user: string, collapsed: boolean) {
  try {
    localStorage.setItem(navKey(user), collapsed ? "1" : "0");
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
  window.dispatchEvent(new Event(PREF_EVENT));
}
function subscribePref(cb: () => void) {
  window.addEventListener(PREF_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(PREF_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

/* ------------------------------------------------------------------ flyout do menu recolhido com triângulo de segurança */

type Pt = { x: number; y: number };
const sign = (p1: Pt, p2: Pt, p3: Pt) => (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y);
function inTriangle(p: Pt, a: Pt, b: Pt, c: Pt) {
  const d1 = sign(p, a, b);
  const d2 = sign(p, b, c);
  const d3 = sign(p, c, a);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}

/**
 * Flyout do menu recolhido: abre ao passar o mouse ou focar o ícone, à frente de tudo (posição fixa).
 * Triângulo de segurança: enquanto o ponteiro anda do último ponto sobre o ícone em direção ao flyout (dentro do
 * triângulo formado com as quinas esquerdas do flyout), passar por outro ícone não troca o grupo nem fecha.
 */
function useFlyout() {
  const [open, setOpen] = useState<string | null>(null);
  const [top, setTop] = useState(0);
  const [left, setLeft] = useState(0);
  const flyRef = useRef<HTMLDivElement>(null);
  const apex = useRef<Pt | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const clear = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = undefined;
  };
  const safe = (p: Pt) => {
    const r = flyRef.current?.getBoundingClientRect();
    const a = apex.current;
    if (!r || !a) return false;
    return inTriangle(p, a, { x: r.left, y: r.top - 8 }, { x: r.left, y: r.bottom + 8 });
  };
  const show = (key: string, el: HTMLElement) => {
    clear();
    const r = el.getBoundingClientRect();
    const side = el.closest(".sidebar")?.getBoundingClientRect();
    setTop(Math.max(8, r.top - 8));
    setLeft((side?.right ?? r.right) + 12);
    setOpen(key);
  };
  const close = () => {
    clear();
    setOpen(null);
  };
  return {
    open,
    top,
    left,
    flyRef,
    close,
    /** ponteiro entrou num ícone */
    enter(key: string, el: HTMLElement, e: React.PointerEvent) {
      if (open === key) return clear();
      const p = { x: e.clientX, y: e.clientY };
      if (open && safe(p)) {
        // a caminho do flyout aberto: só troca se o ponteiro parar sobre este ícone
        clear();
        timer.current = window.setTimeout(() => show(key, el), 350);
        return;
      }
      show(key, el);
    },
    /** ponteiro andando sobre o ícone do grupo aberto: o vértice do triângulo acompanha */
    move(key: string, e: React.PointerEvent) {
      if (open === key) apex.current = { x: e.clientX, y: e.clientY };
    },
    /** ponteiro saiu do ícone */
    leave(e: React.PointerEvent) {
      const p = { x: e.clientX, y: e.clientY };
      clear();
      timer.current = window.setTimeout(close, safe(p) ? 450 : 120);
    },
    flyEnter: clear,
    flyLeave() {
      clear();
      timer.current = window.setTimeout(close, 200);
    },
    show,
  };
}

/* ------------------------------------------------------------------ menu lateral (desktop, 768 px ou mais) */

export function Sidebar({
  username,
  role,
  platformOnly = false,
  platform = false,
  modules = [],
}: {
  username: string;
  role: Role;
  platformOnly?: boolean;
  platform?: boolean;
  modules?: TenantModule[];
}) {
  const path = usePathname();
  const nav = navFor({ role, platformOnly, platform, modules });
  // preferência salva (null no servidor e na hidratação: começa expandido)
  const pref = useSyncExternalStore(subscribePref, () => readPref(username), () => null);
  // nas telas recolhidas por padrão, expandir vale só enquanto o usuário fica nela
  const [override, setOverride] = useState<{ path: string; collapsed: boolean } | null>(null);

  useEffect(() => {
    const on = (e: Event) => {
      const v = (e as CustomEvent<boolean | null>).detail;
      setOverride(v === null ? null : { path: window.location.pathname, collapsed: v });
    };
    window.addEventListener(NAV_EVENT, on);
    return () => window.removeEventListener(NAV_EVENT, on);
  }, []);

  const routeDefault = collapsedByDefault(path);
  const collapsed =
    override && override.path === path ? override.collapsed : path.startsWith("/devices/") ? true : pref !== null ? pref : routeDefault;

  // conta os cliques em recolher/expandir: a animação do logo só roda depois do primeiro
  const [brandAnim, setBrandAnim] = useState(0);
  const toggle = () => {
    const next = !collapsed;
    setBrandAnim((n) => n + 1);
    if (path.startsWith("/devices/")) setOverride({ path, collapsed: next });
    else writePref(username, next);
  };

  // grupo aberto: Acompanhamento e Cadastro começam abertos (como no canvas); Conta só quando a rota é dela.
  // Clicar no topo ou no chevron abre/fecha.
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const isOpen = (e: Entry) => open[e.href] ?? (e.href !== "/account" || active(e, path));

  const { open: flyOpen, top: flyTop, left: flyLeft, flyRef, close: flyClose, enter: flyEnterIcon, move: flyMove, leave: flyLeaveIcon, flyEnter, flyLeave, show: flyShow } = useFlyout();
  const flyGroup = nav.find((e) => e.href === flyOpen && e.children);

  // a largura do conteúdo acompanha o menu (o <main> lê o atributo da .shell)
  useEffect(() => {
    document.querySelector(".shell")?.setAttribute("data-nav", collapsed ? "collapsed" : "expanded");
  }, [collapsed]);

  const roleLabel = platform ? "plataforma" : role === "admin" ? "administrador" : "operador";

  return (
    <aside className={`sidebar${collapsed ? " collapsed" : ""}`} aria-label="Menu principal">
      <div className="side-top">
        <Link href="/" className="side-brand" aria-label="Starx Kiosk, início">
          {/* a chave muda a cada recolher/expandir: o logo remonta e a animação roda (só depois de um clique) */}
          <span key={`${collapsed ? "c" : "e"}-${brandAnim}`} className={`side-brand-mark${brandAnim > 0 ? (collapsed ? " anim-collapse" : " anim-expand") : ""}`}>
            {collapsed ? <StarxSymbol size={30} /> : <StarxLogo size={30} />}
          </span>
        </Link>
        <button
          type="button"
          className="side-collapse"
          onClick={toggle}
          aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
          title={collapsed ? "Expandir menu" : "Recolher menu"}
          aria-expanded={!collapsed}
        >
          {collapsed ? <PanelLeftOpen size={20} strokeWidth={1.75} aria-hidden /> : <PanelLeftClose size={20} strokeWidth={1.75} aria-hidden />}
        </button>
      </div>

      <nav className="side-nav">
        {nav.map((e) => {
          const on = active(e, path);
          const here = e.match(path);
          if (collapsed) {
            return (
              <AnimateIcon key={e.href} animateOnHover animateOnTap asChild>
                <Link
                  href={e.href}
                  className={`nav-item icon-only${on ? " active" : ""}${flyOpen === e.href && e.children ? " flyout-open" : ""}`}
                  aria-current={here ? "page" : undefined}
                  aria-label={e.label}
                  aria-haspopup={e.children ? "true" : undefined}
                  aria-expanded={e.children ? flyOpen === e.href : undefined}
                  title={e.children ? undefined : e.label}
                  onPointerEnter={(ev) => flyEnterIcon(e.href, ev.currentTarget, ev)}
                  onPointerMove={(ev) => flyMove(e.href, ev)}
                  onPointerLeave={(ev) => flyLeaveIcon(ev)}
                  onFocus={(ev) => flyShow(e.href, ev.currentTarget)}
                  onKeyDown={(ev) => ev.key === "Escape" && flyClose()}
                >
                  <e.icon size={20} strokeWidth={1.75} aria-hidden />
                </Link>
              </AnimateIcon>
            );
          }
          if (!e.children) {
            return (
              <AnimateIcon key={e.href} animateOnHover animateOnTap asChild>
                <Link href={e.href} className={`nav-item${on ? " active" : ""}`} aria-current={here ? "page" : undefined}>
                  <e.icon size={18} strokeWidth={1.75} aria-hidden />
                  <span>{e.label}</span>
                </Link>
              </AnimateIcon>
            );
          }
          const expanded = isOpen(e);
          const subId = `sub-${e.href.replace(/\W/g, "") || "root"}`;
          return (
            <div key={e.href} className="side-group">
              <div className={`nav-item group-head${on ? " active" : ""}`}>
                <AnimateIcon animateOnHover animateOnTap asChild>
                  <Link href={e.href} className="group-link" aria-current={here ? "page" : undefined} onClick={() => setOpen((o) => ({ ...o, [e.href]: true }))}>
                    <e.icon size={18} strokeWidth={1.75} aria-hidden />
                    <span>{e.label}</span>
                  </Link>
                </AnimateIcon>
                <button
                  type="button"
                  className="group-toggle"
                  aria-expanded={expanded}
                  aria-controls={subId}
                  aria-label={`${expanded ? "Fechar" : "Abrir"} ${e.label}`}
                  onClick={() => setOpen((o) => ({ ...o, [e.href]: !expanded }))}
                >
                  <ChevronDown size={16} strokeWidth={1.75} aria-hidden />
                </button>
              </div>
              <div id={subId} className="side-sub" hidden={!expanded}>
                {e.children.map((k) => (
                  <Link key={k.href} href={k.href} className={`side-link${k.match(path) ? " active" : ""}`} aria-current={k.match(path) ? "page" : undefined}>
                    {k.label}
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </nav>

      {collapsed && flyGroup?.children && (
        <div
          ref={flyRef}
          className="side-flyout"
          role="group"
          aria-label={flyGroup.label}
          style={{ top: flyTop, left: flyLeft }}
          onPointerEnter={flyEnter}
          onPointerLeave={flyLeave}
          onBlur={(ev) => {
            if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) flyLeave();
          }}
          onFocus={flyEnter}
          onKeyDown={(ev) => ev.key === "Escape" && flyClose()}
        >
          <Link href={flyGroup.href} className={`side-flyout-title${flyGroup.match(path) ? " active" : ""}`} onClick={flyClose}>
            {flyGroup.label}
          </Link>
          {flyGroup.children.map((k) => (
            <Link key={k.href} href={k.href} className={`side-link${k.match(path) ? " active" : ""}`} aria-current={k.match(path) ? "page" : undefined} onClick={flyClose}>
              {k.label}
            </Link>
          ))}
        </div>
      )}

      <div className="side-user">
        <Link href="/account" className="side-who" title="Minha conta" aria-label={`Minha conta: ${username}`}>
          <span className="avatar" aria-hidden>
            {initials(username)}
          </span>
          {!collapsed && (
            <span className="side-who-text">
              <span className="side-who-name">{username}</span>
              <span className="side-who-role">{roleLabel}</span>
            </span>
          )}
        </Link>
        <form action={logout}>
          <AnimateIcon animateOnHover animateOnTap asChild>
            <button className={`logout${collapsed ? " icon-only" : ""}`} aria-label={collapsed ? "Sair" : undefined} title={collapsed ? "Sair" : undefined}>
              <LogOut size={18} strokeWidth={1.75} aria-hidden />
              {!collapsed && "Sair"}
            </button>
          </AnimateIcon>
        </form>
      </div>
    </aside>
  );
}

/* ------------------------------------------------------------------ celular (até 767 px): barra inferior */

type Tab = { href: string; label: string; icon: Icon; match: (p: string) => boolean };

const ACCOUNT_AREA = ["/conta", "/account", "/reports", "/apps", "/profiles", "/users", "/titulares", "/enroll", "/platform"];
const TAB_ACCOUNT: Tab = { href: "/conta", label: "Conta", icon: UserRound, match: (p) => ACCOUNT_AREA.some((a) => p.startsWith(a)) };
const TAB_LIVE: Tab = { href: "/operations", label: "Ao vivo", icon: Radio, match: (p) => p === "/operations" };
const TAB_LOADS: Tab = { href: "/cargas", label: "Cargas", icon: Truck, match: (p) => p.startsWith("/cargas") || (isOpsLive(p) && p !== "/operations") };
const TAB_DEVICES: Tab = { href: "/", label: "Aparelhos", icon: Smartphone, match: (p) => p === "/" || p.startsWith("/devices") };
const TAB_COMPANIES: Tab = { href: "/platform", label: "Empresas", icon: Layers, match: (p) => p.startsWith("/platform") };

const QUICK = [
  { href: "/operations/erros", title: "Consultar erro", sub: "Erros de bipagem por tipo e histórico", icon: TriangleAlert },
  { href: "/colaboradores", title: "Consultar colaborador", sub: "Score, cargas e último coletor", icon: Users },
  { href: "/operations/codigo", title: "Consultar carga", sub: "Pelo código do volume ou CTRC", icon: Search },
];

/**
 * Barra inferior flutuante: Ao vivo · Cargas · + · Aparelhos · Conta. O + abre a folha de ações rápidas logo acima
 * da barra (sem fundo escurecido); fecha ao tocar fora, no ×, com Esc ou ao escolher uma ação.
 * Sem a leitura do SSW no plano não há Ao vivo, Cargas nem +; a plataforma fora de uma empresa vê Empresas e Conta.
 */
export function TabBar({
  platformOnly = false,
  modules = [],
}: {
  role: Role;
  platformOnly?: boolean;
  platform?: boolean;
  modules?: TenantModule[];
}) {
  const path = usePathname();
  const ops = !platformOnly && modules.includes("ssw_reader");
  // a folha fica aberta só na rota em que foi aberta (navegar fecha)
  const [quickAt, setQuickAt] = useState<string | null>(null);
  const quick = quickAt === path;
  const setQuick = (v: boolean | ((q: boolean) => boolean)) => setQuickAt((typeof v === "function" ? v(quick) : v) ? path : null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const plusRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!quick) return;
    sheetRef.current?.querySelector<HTMLElement>("a")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setQuickAt(null);
        plusRef.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!sheetRef.current?.contains(t) && !plusRef.current?.contains(t)) setQuickAt(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [quick]);

  const left: Tab[] = platformOnly ? [TAB_COMPANIES] : ops ? [TAB_LIVE, TAB_LOADS] : [TAB_DEVICES];
  const right: Tab[] = platformOnly ? [TAB_ACCOUNT] : ops ? [TAB_DEVICES, TAB_ACCOUNT] : [TAB_ACCOUNT];

  const tab = (t: Tab) => {
    const on = t.match(path);
    return (
      <AnimateIcon key={t.href} animateOnTap asChild>
        <Link href={t.href} className={`tab-item${on ? " active" : ""}`} aria-current={on ? "page" : undefined}>
          <t.icon size={22} strokeWidth={1.75} aria-hidden />
          <span>{t.label}</span>
        </Link>
      </AnimateIcon>
    );
  };

  return (
    <>
      {ops && (
        <div ref={sheetRef} id="quick-actions" className="quick-sheet" hidden={!quick} role="menu" aria-label="Ações rápidas">
          {QUICK.map((q) => (
            <AnimateIcon key={q.href} animateOnHover animateOnTap asChild>
            <Link href={q.href} className="quick-item" role="menuitem" onClick={() => setQuick(false)}>
              <span className="quick-ico" aria-hidden>
                <q.icon size={20} strokeWidth={1.75} />
              </span>
              <span className="quick-text">
                <strong>{q.title}</strong>
                <span>{q.sub}</span>
              </span>
              <ChevronRight size={18} strokeWidth={1.75} aria-hidden className="quick-chev" />
            </Link>
            </AnimateIcon>
          ))}
        </div>
      )}
      <nav className="tabbar" aria-label="Navegação">
        {left.map(tab)}
        {ops && (
          <div className="tab-plus-slot">
            <button
              ref={plusRef}
              type="button"
              className="tab-plus"
              aria-label={quick ? "Fechar ações rápidas" : "Ações rápidas"}
              aria-haspopup="menu"
              aria-expanded={quick}
              aria-controls="quick-actions"
              onClick={() => setQuick((q) => !q)}
            >
              <AnimatedIcon variant="tilt">{quick ? <X size={24} strokeWidth={2} aria-hidden /> : <Plus size={24} strokeWidth={2} aria-hidden />}</AnimatedIcon>
            </button>
          </div>
        )}
        {right.map(tab)}
      </nav>
    </>
  );
}

/* ------------------------------------------------------------------ tela Conta do celular (/conta) */

export function AccountMenu({
  username,
  role,
  platformOnly = false,
  platform = false,
  modules = [],
}: {
  username: string;
  role: Role;
  platformOnly?: boolean;
  platform?: boolean;
  modules?: TenantModule[];
}) {
  const c: Ctx = { role, platformOnly, platform, modules };
  const sections: { title: string; items: { href: string; label: string }[] }[] = [
    {
      title: "Análise",
      items: [{ href: "/reports", label: "Relatórios", module: "ssw_reader" as const }].filter((l) => allowed({ ...l, match: () => false }, c)),
    },
    {
      title: "Cadastro",
      items: [
        { href: "/apps", label: "Apps", platformOk: true },
        { href: "/profiles", label: "Perfis" },
      ].filter((l) => allowed({ ...l, match: () => false }, c)),
    },
    {
      title: "Administração",
      items: [
        { href: "/platform", label: "Empresas", platform: true, platformOk: true },
        { href: "/users", label: "Usuários", adminOnly: true },
        { href: "/titulares", label: "Privacidade", adminOnly: true },
      ].filter((l) => allowed({ ...l, match: () => false }, c)),
    },
  ].filter((s) => s.items.length);
  const roleLabel = platform ? "plataforma" : role === "admin" ? "administrador" : "operador";
  return (
    <div className="stack account-menu">
      <Link href="/account" className="card account-menu-user">
        <span className="avatar account-avatar" aria-hidden>
          {initials(username)}
        </span>
        <span className="account-menu-who">
          <strong>{username}</strong>
          <span className="muted">{roleLabel} · Minha conta</span>
        </span>
        <ChevronRight size={18} strokeWidth={1.75} aria-hidden className="quick-chev" />
      </Link>
      {sections.map((s) => (
        <section key={s.title} className="card account-menu-sec" aria-label={s.title}>
          <h2 className="section-label">{s.title}</h2>
          {s.items.map((i) => (
            <Link key={i.href} href={i.href} className="account-menu-item">
              <span>{i.label}</span>
              <ChevronRight size={18} strokeWidth={1.75} aria-hidden className="quick-chev" />
            </Link>
          ))}
        </section>
      ))}
      {!platformOnly && (
        <Link href="/enroll" className="button primary account-menu-cta">
          + Cadastrar aparelho
        </Link>
      )}
      <form action={logout}>
        <button className="account-menu-logout">
          <LogOut size={18} strokeWidth={1.75} aria-hidden /> Sair
        </button>
      </form>
    </div>
  );
}
