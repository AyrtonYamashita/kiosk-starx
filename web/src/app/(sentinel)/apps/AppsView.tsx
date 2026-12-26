"use client";

import { useState } from "react";
import { Button, Drawer, PageHeader, Segmented } from "@/ds";
import type { Releases, RepoApp } from "@/lib/api";
import { useMediaQuery } from "@/lib/client";
import { KioskHero } from "./KioskHero";
import { KioskHistory } from "./KioskHistory";
import { ReaderHistory } from "./ReaderHistory";
import { RepoApps } from "./RepoApps";
import { KioskUpload, KioskUploadForm, RepoUpload, RepoUploadForm } from "./Uploads";
import s from "./apps.module.css";

/**
 * Apps. Empresa: versão atual do kiosk, histórico de versões, enviar app ao repositório e os apps do repositório.
 * Plataforma: versão atual, subir APK do kiosk, histórico do kiosk e do leitor do SSW. No celular, "Enviar" abre o
 * envio num painel (Kiosk ou Aplicativo, conforme o que a conta pode enviar).
 */
export function AppsView({
  platform,
  canPublish,
  releases,
  autoUpdate,
  kioskMaxMb,
  repo,
  repoMaxMb,
}: {
  platform: boolean;
  canPublish: boolean;
  releases: Releases;
  autoUpdate: boolean;
  kioskMaxMb: number;
  repo: RepoApp[] | null;
  repoMaxMb: number;
}) {
  const narrow = useMediaQuery("(max-width: 767px)");
  const pilots = releases.devices.filter((d) => d.pilot).length;
  const canKiosk = canPublish;
  const canRepo = repo !== null;
  const [sendOpen, setSendOpen] = useState(false);
  const [sendWhat, setSendWhat] = useState<"kiosk" | "app">(canRepo ? "app" : "kiosk");

  return (
    <div className={s.page}>
      <PageHeader
        title="Apps"
        subtitle={narrow ? undefined : platform ? "Versões do Kiosk e do leitor SSW distribuídas para todas as empresas" : "Aplicativos e versões disponíveis para os aparelhos"}
        mobileActions={
          canKiosk || canRepo ? (
            <Button icon="subiu" onClick={() => setSendOpen(true)}>
              Enviar
            </Button>
          ) : undefined
        }
      />

      <KioskHero data={releases} platform={platform} />
      {canKiosk && !narrow && <KioskUpload maxApkMb={kioskMaxMb} pilots={pilots} />}
      <KioskHistory data={releases} canPublish={canPublish} autoUpdate={autoUpdate} narrow={narrow} />
      {platform && <ReaderHistory data={releases} canPublish={canPublish} narrow={narrow} />}
      {canRepo && !narrow && <RepoUpload maxApkMb={repoMaxMb} />}
      {canRepo && <RepoApps apps={repo} narrow={narrow} />}

      <Drawer
        open={sendOpen}
        onOpenChange={setSendOpen}
        title={sendWhat === "kiosk" ? "Enviar nova versão do Kiosk" : "Enviar aplicativo para o repositório"}
        description={sendWhat === "kiosk" ? "Atualiza o app que roda nos coletores" : "Deixa um app disponível para usar nos perfis"}
      >
        <div className={s.drawerBody}>
          {canKiosk && canRepo && (
            <Segmented
              label="O que enviar"
              className={s.sendWhat}
              value={sendWhat}
              onChange={setSendWhat}
              options={[
                { value: "kiosk", label: "Kiosk" },
                { value: "app", label: "Aplicativo" },
              ]}
            />
          )}
          {sendWhat === "kiosk" && canKiosk ? (
            <KioskUploadForm maxApkMb={kioskMaxMb} pilots={pilots} onDone={() => setSendOpen(false)} />
          ) : canRepo ? (
            <RepoUploadForm maxApkMb={repoMaxMb} onDone={() => setSendOpen(false)} />
          ) : null}
        </div>
      </Drawer>
    </div>
  );
}
