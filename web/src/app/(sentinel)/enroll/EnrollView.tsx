"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon, PageHeader, Segmented } from "@/ds";
import type { Enrollment, Release } from "@/lib/api";
import { useMediaQuery } from "@/lib/client";
import { CodeDrawer } from "./CodeDrawer";
import { CodeList } from "./CodeList";
import { NewCode } from "./NewCode";
import { QrInstall } from "./QrInstall";
import { UsbInstall } from "./UsbInstall";
import s from "./enroll.module.css";

export type Method = "codigo" | "usb" | "qr";
export type ProfileOption = { id: string; name: string };

/**
 * Cadastrar aparelho. No computador, três métodos (código, cabo USB, QR Code) num controle segmentado; no celular,
 * "Novo código" e "Códigos criados" (cabo USB precisa de computador; QR fica no computador, onde se lê com o aparelho).
 * Clicar num código abre os detalhes num painel lateral, com os comandos de instalação.
 */
export function EnrollView({
  enrollments,
  release,
  profiles,
  planFull,
  method: initialMethod,
  openCode,
  mobileList,
}: {
  enrollments: Enrollment[];
  release: Release | null;
  profiles: ProfileOption[];
  planFull: { used: number; limit: number } | null;
  method: Method;
  openCode: string | null;
  mobileList: boolean;
}) {
  const router = useRouter();
  const narrow = useMediaQuery("(max-width: 767px)");
  const [method, setMethod] = useState<Method>(initialMethod);
  const [mobileTab, setMobileTab] = useState<"novo" | "lista">(mobileList ? "lista" : "novo");
  const [detail, setDetail] = useState<string | null>(openCode);
  // código escolhido nas abas de cabo USB e QR Code (o mais novo ativo, se ninguém escolheu)
  const active = enrollments.filter((e) => e.status === "active");
  const [codeId, setCodeId] = useState<string>("");
  const chosen = active.find((e) => e.id === codeId) ?? active[0] ?? null;
  const shown = enrollments.find((e) => e.id === detail) ?? null;

  const go = (m: Method) => {
    setMethod(m);
    // o endereço acompanha a aba (voltar e recarregar continuam nela)
    router.replace(m === "codigo" ? "/enroll" : `/enroll?metodo=${m}`, { scroll: false });
  };
  const useCode = (id: string, m: Method) => {
    setCodeId(id);
    setDetail(null);
    go(m);
  };

  const notices = (
    <>
      {!release && (
        <p className={s.notice} role="status">
          <Icon name="alerta" size={16} />
          <span>Nenhum APK publicado no servidor: a instalação por cabo USB e o QR Code ficam indisponíveis até publicar o app do kiosk.</span>
        </p>
      )}
      {planFull && (
        <p className={s.notice} role="status">
          <Icon name="alerta" size={16} />
          <span>
            Plano: <strong>{planFull.used}</strong> de <strong>{planFull.limit}</strong> aparelhos em uso. Limite atingido: aparelhos novos não entram (recadastrar
            um que já está no painel continua valendo). Remova um aparelho ou fale com a PStarX para aumentar o plano.
          </span>
        </p>
      )}
    </>
  );

  const list = <CodeList enrollments={enrollments} onOpen={setDetail} narrow={narrow} />;

  return (
    <div className={s.page}>
      <PageHeader title="Cadastrar aparelho" subtitle={narrow ? undefined : "Registre novos aparelhos por código, cabo USB ou QR Code"} />
      {notices}

      {narrow ? (
        <>
          <Segmented
            label="Seção"
            className={s.mobileTabs}
            value={mobileTab}
            onChange={setMobileTab}
            options={[
              { value: "novo", label: "Novo código" },
              { value: "lista", label: `Códigos criados (${enrollments.length})` },
            ]}
          />
          {mobileTab === "novo" ? <NewCode profiles={profiles} onCreated={() => setMobileTab("lista")} /> : list}
        </>
      ) : (
        <>
          <Segmented
            label="Método de cadastro"
            className={s.methods}
            value={method}
            onChange={go}
            options={[
              { value: "codigo", label: "Código" },
              { value: "usb", label: "Cabo USB" },
              { value: "qr", label: "QR Code" },
            ]}
          />
          {method === "codigo" && (
            <>
              <NewCode profiles={profiles} />
              {list}
            </>
          )}
          {method === "usb" && <UsbInstall codes={active} chosen={chosen} onChoose={setCodeId} release={release} />}
          {method === "qr" && <QrInstall codes={active} chosen={chosen} onChoose={setCodeId} release={release} />}
        </>
      )}

      <CodeDrawer
        enrollment={shown}
        release={release}
        narrow={narrow}
        onClose={() => {
          setDetail(null);
          if (openCode) router.replace("/enroll", { scroll: false });
        }}
        onUse={useCode}
      />
    </div>
  );
}
