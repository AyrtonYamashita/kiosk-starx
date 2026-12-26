"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ButtonLink, Card, Icon, PageHeader, Segmented, type IconName } from "@/ds";
import type { Me, MfaInfo, PushInfo, SessionInfo } from "@/lib/api";
import { useMediaQuery } from "@/lib/client";
import { Access } from "./Access";
import { Accessibility } from "./Accessibility";
import { Notifications } from "./Notifications";
import { Appearance, Password, Profile } from "./ProfileSections";
import { Security } from "./Security";
import s from "./account.module.css";

type SectionId = "perfil" | "senha" | "aparencia" | "notificacoes" | "verificacao" | "acessos" | "acessibilidade";
type Tab = "perfil" | "seguranca" | "acessos";

const SECTIONS: { id: SectionId; label: string; icon: IconName; tab: Tab }[] = [
  { id: "perfil", label: "Perfil", icon: "usuarios", tab: "perfil" },
  { id: "senha", label: "Senha", icon: "cadeado", tab: "seguranca" },
  { id: "aparencia", label: "Aparência", icon: "aparencia", tab: "perfil" },
  { id: "notificacoes", label: "Notificações", icon: "notificacoes", tab: "perfil" },
  { id: "verificacao", label: "Verificação em duas etapas", icon: "chave", tab: "seguranca" },
  { id: "acessos", label: "Acessos", icon: "sessoes", tab: "acessos" },
  { id: "acessibilidade", label: "Acessibilidade", icon: "acessibilidade", tab: "perfil" },
];

type Props = {
  me: Me;
  sessions: SessionInfo[];
  idleHours: number;
  mfa: MfaInfo;
  push: PushInfo | null;
  section?: string;
  privacy: boolean;
};

/**
 * Minha conta. Desktop e tablet: as seções num menu à esquerda e uma de cada vez à direita (?secao= no endereço).
 * Celular: voltar para Conta e três abas (Perfil, Segurança, Acessos) com as seções empilhadas.
 */
export function AccountView({ me, sessions, idleHours, mfa, push, section, privacy }: Props) {
  const router = useRouter();
  const narrow = useMediaQuery("(max-width: 767px)");
  const sections = SECTIONS.filter((x) => x.id !== "notificacoes" || push);
  const first = sections.find((x) => x.id === section)?.id ?? "perfil";
  const [current, setCurrent] = useState<SectionId>(first);
  const [tab, setTab] = useState<Tab>(SECTIONS.find((x) => x.id === first)?.tab ?? "perfil");

  const go = (id: SectionId) => {
    setCurrent(id);
    setTab(SECTIONS.find((x) => x.id === id)?.tab ?? "perfil");
    router.replace(id === "perfil" ? "/account" : `/account?secao=${id}`, { scroll: false });
  };

  const body = (id: SectionId) => {
    switch (id) {
      case "perfil":
        return <Profile me={me} mfa={mfa} privacy={privacy} title={narrow ? "Seus dados" : "Perfil"} onManage={() => go("verificacao")} />;
      case "senha":
        return <Password />;
      case "aparencia":
        return <Appearance />;
      case "notificacoes":
        return push ? <Notifications info={push} /> : null;
      case "verificacao":
        return <Security mfa={mfa} />;
      case "acessos":
        return <Access mfa={mfa} sessions={sessions} idleHours={idleHours} />;
      case "acessibilidade":
        return <Accessibility sessions={sessions} />;
    }
  };

  if (narrow)
    return (
      <div className={s.page}>
        <header className={s.mobileHead}>
          <ButtonLink href="/conta" variant="secondary" icon="seta-esquerda" iconOnly label="Voltar para Conta" />
          <h1 className={s.mobileTitle}>Minha conta</h1>
        </header>
        <Segmented
          label="Seções de Minha conta"
          value={tab}
          onChange={(v) => setTab(v as Tab)}
          options={[
            { value: "perfil", label: "Perfil" },
            { value: "seguranca", label: "Segurança" },
            { value: "acessos", label: "Acessos" },
          ]}
          className={s.mobileTabs}
        />
        {sections
          .filter((x) => x.tab === tab)
          .map((x) => (
            <Card key={x.id} className={s.card}>
              {body(x.id)}
            </Card>
          ))}
      </div>
    );

  return (
    <div className={s.page}>
      <PageHeader title="Minha conta" subtitle="Seus dados, segurança e preferências" />
      <div className={s.layout}>
        <nav className={s.nav} aria-label="Seções de Minha conta">
          {sections.map((x) => (
            <button
              key={x.id}
              type="button"
              className={s.navItem}
              aria-current={current === x.id ? "page" : undefined}
              onClick={() => go(x.id)}
            >
              <Icon name={x.icon} size={18} />
              {x.label}
            </button>
          ))}
        </nav>
        <Card className={s.card} key={current}>
          {body(current)}
        </Card>
      </div>
    </div>
  );
}
