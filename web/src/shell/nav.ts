import type { IconName } from "@/ds";
import type { TenantModule } from "@/lib/plan";

/*
  Menu do Sentinel MDM (quadros Nav-Desktop, Nav-Mobile e Nav-Hierarquia): Aparelhos como item raiz e três grupos
  (Acompanhamento, Cadastro, Conta). Os endereços são os de sempre; só o desenho mudou.
  Regras de acesso iguais às do menu antigo: módulo do plano (leitor SSW), só administrador, usuário da plataforma.
*/

export type Role = "admin" | "operator";
export type NavCtx = {
  role: Role;
  platformOnly: boolean;
  platform: boolean;
  modules: readonly TenantModule[];
};

export type NavItem = {
  href: string;
  label: string;
  icon: IconName;
  match: (p: string) => boolean;
  adminOnly?: boolean;
  module?: TenantModule;
  /** aparece para o usuário da plataforma fora de uma empresa */
  platformOk?: boolean;
  /** só para usuários da plataforma */
  platform?: boolean;
};
export type NavGroup = { label: string | null; items: NavItem[] };

const isLive = (p: string) => p === "/operations";
/** detalhe de uma carga (/operations/<coletor>): fica em Cargas, como no protótipo */
const isLoadDetail = (p: string) =>
  p.startsWith("/operations/") &&
  !p.startsWith("/operations/erros") &&
  !p.startsWith("/operations/codigo");

export const ITEMS = {
  empresas: {
    href: "/platform",
    label: "Empresas",
    icon: "empresa",
    match: (p) => p.startsWith("/platform"),
    platform: true,
    platformOk: true,
  },
  aparelhos: {
    href: "/",
    label: "Aparelhos",
    icon: "dispositivos",
    match: (p) => p === "/" || p.startsWith("/devices"),
  },
  aoVivo: {
    href: "/operations",
    label: "Ao vivo",
    icon: "bipagens",
    match: isLive,
    module: "ssw_reader",
  },
  cargas: {
    href: "/cargas",
    label: "Cargas",
    icon: "cargas",
    match: (p) => p.startsWith("/cargas") || isLoadDetail(p),
    module: "ssw_reader",
  },
  erros: {
    href: "/operations/erros",
    label: "Erros de bipagem",
    icon: "erros",
    match: (p) => p.startsWith("/operations/erros"),
    module: "ssw_reader",
  },
  colaboradores: {
    href: "/colaboradores",
    label: "Colaboradores",
    icon: "colaboradores",
    match: (p) => p.startsWith("/colaboradores"),
    module: "ssw_reader",
  },
  consultar: {
    href: "/operations/codigo",
    label: "Consultar carga",
    icon: "buscar",
    match: (p) => p.startsWith("/operations/codigo"),
    module: "ssw_reader",
  },
  relatorios: {
    href: "/reports",
    label: "Relatórios",
    icon: "relatorios",
    match: (p) => p.startsWith("/reports"),
    module: "ssw_reader",
  },
  cadastrar: {
    href: "/enroll",
    label: "Cadastrar aparelho",
    icon: "mais",
    match: (p) => p.startsWith("/enroll"),
  },
  apps: {
    href: "/apps",
    label: "Apps",
    icon: "aplicativos",
    match: (p) => p.startsWith("/apps"),
    platformOk: true,
  },
  perfis: {
    href: "/profiles",
    label: "Perfis",
    icon: "configuracoes",
    match: (p) => p.startsWith("/profiles"),
  },
  minhaConta: {
    href: "/account",
    label: "Minha conta",
    icon: "usuarios",
    match: (p) => p.startsWith("/account"),
    platformOk: true,
  },
  usuarios: {
    href: "/users",
    label: "Usuários",
    icon: "usuarios-gerir",
    match: (p) => p.startsWith("/users"),
    adminOnly: true,
  },
  privacidade: {
    href: "/titulares",
    label: "Privacidade",
    icon: "seguranca",
    match: (p) => p.startsWith("/titulares"),
    adminOnly: true,
  },
} satisfies Record<string, NavItem>;

export function allowed(i: NavItem, c: NavCtx) {
  return (
    (!i.platform || c.platform) &&
    (!i.adminOnly || c.role === "admin") &&
    (!i.module || c.modules.includes(i.module)) &&
    (!c.platformOnly || !!i.platformOk)
  );
}

const only = (c: NavCtx, groups: NavGroup[]) =>
  groups
    .map((g) => ({ ...g, items: g.items.filter((i) => allowed(i, c)) }))
    .filter((g) => g.items.length > 0);

/** Menu lateral: grupos visíveis para o papel, o plano e o tipo de usuário. */
export function sideNav(c: NavCtx): NavGroup[] {
  if (c.platformOnly)
    return only(c, [
      { label: "Plataforma", items: [ITEMS.empresas, ITEMS.apps] },
      { label: "Conta", items: [ITEMS.minhaConta] },
    ]);
  return only(c, [
    { label: null, items: [ITEMS.empresas, ITEMS.aparelhos] },
    {
      label: "Acompanhamento",
      items: [
        ITEMS.aoVivo,
        ITEMS.cargas,
        ITEMS.erros,
        ITEMS.colaboradores,
        ITEMS.consultar,
        ITEMS.relatorios,
      ],
    },
    { label: "Cadastro", items: [ITEMS.cadastrar, ITEMS.apps, ITEMS.perfis] },
    {
      label: "Conta",
      items: [ITEMS.minhaConta, ITEMS.usuarios, ITEMS.privacidade],
    },
  ]);
}

/** Seção Conta do celular (/conta): o que não cabe na barra inferior, em grupos. */
export function accountHub(c: NavCtx): NavGroup[] {
  if (c.platformOnly)
    return only(c, [
      { label: "Plataforma", items: [ITEMS.empresas, ITEMS.apps] },
      { label: "Conta", items: [ITEMS.minhaConta] },
    ]);
  return only(c, [
    { label: "Plataforma", items: [ITEMS.empresas] },
    { label: "Cadastro", items: [ITEMS.apps, ITEMS.perfis, ITEMS.cadastrar] },
    { label: "Análise", items: [ITEMS.relatorios] },
    {
      label: "Conta",
      items: [ITEMS.minhaConta, ITEMS.usuarios, ITEMS.privacidade],
    },
  ]);
}

export const CONTA_HUB: NavItem = {
  href: "/conta",
  label: "Conta",
  icon: "usuarios",
  match: (p: string) =>
    p.startsWith("/conta") ||
    p.startsWith("/account") ||
    p.startsWith("/users") ||
    p.startsWith("/titulares") ||
    p.startsWith("/apps") ||
    p.startsWith("/profiles") ||
    p.startsWith("/reports") ||
    p.startsWith("/enroll") ||
    p.startsWith("/platform"),
};

/** Barra inferior do celular: até quatro abas e o botão + no meio (quando há ações rápidas). */
export function bottomTabs(c: NavCtx): NavItem[] {
  const hub = [CONTA_HUB];
  if (c.platformOnly)
    return ([ITEMS.empresas] as NavItem[])
      .filter((i) => allowed(i, c))
      .concat(hub);
  return ([ITEMS.aparelhos, ITEMS.aoVivo, ITEMS.cargas] as NavItem[])
    .filter((i) => allowed(i, c))
    .concat(hub);
}

/** Folha de ações rápidas (botão +). Sem o leitor SSW, o atalho é cadastrar um aparelho. */
export function quickActions(
  c: NavCtx,
): { href: string; label: string; icon: IconName }[] {
  if (c.platformOnly) return [];
  if (c.modules.includes("ssw_reader"))
    return [
      { href: ITEMS.erros.href, label: "Consultar erro", icon: "erros" },
      {
        href: ITEMS.colaboradores.href,
        label: "Consultar colaborador",
        icon: "colaboradores",
      },
      { href: ITEMS.consultar.href, label: "Consultar carga", icon: "cargas" },
    ];
  return [
    { href: ITEMS.cadastrar.href, label: "Cadastrar aparelho", icon: "mais" },
  ];
}

export const roleLabel = (c: Pick<NavCtx, "platform" | "role">) =>
  c.platform ? "Plataforma" : c.role === "admin" ? "Administrador" : "Operador";

/** Cookie do menu recolhido no desktop (lido no servidor para não piscar ao carregar). */
export const NAV_COOKIE = "sentinel-nav";
