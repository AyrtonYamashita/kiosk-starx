import Link from "next/link";
import { Avatar, Icon, PageHeader } from "@/ds";
import { logout } from "@/lib/actions";
import { api, type Me } from "@/lib/api";
import { accountHub, roleLabel, type NavCtx } from "@/shell/nav";
import s from "./conta.module.css";

export const metadata = { title: "Conta · Sentinel MDM" };

/** Conta (Proto-Conta-mobile, aba da barra inferior): quem está conectado, o que não cabe na barra e Sair. */
export default async function ContaPage() {
  const me = await api<Me>("/v1/admin/me");
  const ctx: NavCtx = { role: me.role, platformOnly: !me.tenant, platform: me.platform, modules: me.plan?.modules ?? [] };
  const name = me.displayName ?? me.username;
  return (
    <div className={s.page}>
      <PageHeader title="Conta" />
      <Link href="/account" className={s.who}>
        <Avatar name={name} className={s.avatar} />
        <span className={s.whoText}>
          <span className={s.whoName}>{name}</span>
          <span className={s.whoRole}>{roleLabel(ctx)}</span>
        </span>
        <Icon name="seta-direita" size={18} className={s.chevron} />
      </Link>
      {accountHub(ctx).map((g) => (
        <section key={g.label ?? "_"} className={s.group} aria-labelledby={g.label ? `g-${g.label}` : undefined}>
          {g.label && (
            <h2 className={s.groupLabel} id={`g-${g.label}`}>
              {g.label}
            </h2>
          )}
          <ul className={s.list}>
            {g.items.map((i) => (
              <li key={i.href}>
                <Link href={i.href} className={s.item}>
                  <Icon name={i.icon} size={20} />
                  <span className={s.itemLabel}>{i.label}</span>
                  <Icon name="seta-direita" size={18} className={s.chevron} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <form action={logout} className={s.list}>
        <button type="submit" className={s.logout}>
          <Icon name="sair" size={20} />
          Sair
        </button>
      </form>
    </div>
  );
}
