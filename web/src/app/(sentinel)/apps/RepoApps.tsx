"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Button, Card, ConfirmDialog, DetailRow, DetailSection, Drawer, EmptyState, Field, Icon, Input, Table, Td, Th, Tr } from "@/ds";
import type { RepoApp } from "@/lib/api";
import { deleteApp, deleteAppVersion, renameApp } from "@/lib/actions";
import { useRun } from "../devices/[id]/DeviceForms";
import { day, size } from "./format";
import s from "./apps.module.css";

/** Perfis que usam o app: link quando a tela de perfis já existe no visual novo. */
function Profiles({ app }: { app: RepoApp }) {
  if (!app.profiles.length) return <span className={s.muted}>Sem perfil</span>;
  return (
    <>
      {app.profiles.map((p, i) => (
        <span key={p.id}>
          {i > 0 && ", "}
          <Link href={`/profiles/${p.id}`} className={s.link} onClick={(e) => e.stopPropagation()}>
            {p.name}
          </Link>
        </span>
      ))}
    </>
  );
}

/** Detalhes de um app do repositório: números, versões (remover uma), nome no painel e remover do repositório. */
function AppDrawer({ app, onClose }: { app: RepoApp | null; onClose: () => void }) {
  const { run, busy } = useRun();
  const [label, setLabel] = useState(app?.label ?? "");
  return (
    <Drawer
      open={!!app}
      onOpenChange={(o) => !o && onClose()}
      title={app?.label ?? "Aplicativo"}
      description={app ? <span className={s.mono}>{app.packageName}</span> : undefined}
      width={600}
      footer={
        app ? (
          <div className={s.drawerFoot}>
            <ConfirmDialog
              title={`Remover ${app.label} do repositório?`}
              description="Todas as versões saem do repositório. Os aparelhos continuam com o app instalado."
              confirmLabel="Remover"
              onConfirm={async () => {
                if (await run(deleteApp, { packageName: app.packageName }, { title: "Removido do repositório" })) onClose();
              }}
              trigger={
                <Button variant="tertiary" icon="lixeira" className={s.danger}>
                  Remover do repositório
                </Button>
              }
            />
          </div>
        ) : undefined
      }
    >
      {app && (
        <div className={s.drawerBody}>
          <DetailSection title="Aplicativo">
            <DetailRow label="Instalado em">
              {app.installedDevices} {app.installedDevices === 1 ? "aparelho" : "aparelhos"}
            </DetailRow>
            <DetailRow label="Na versão mais nova">{app.upToDateDevices}</DetailRow>
            <DetailRow label="Usado em">
              <Profiles app={app} />
            </DetailRow>
            <DetailRow label="Assinatura SHA-256" mono>
              <span className={s.hash}>{app.signingCertSha256}</span>
            </DetailRow>
          </DetailSection>

          <form
            className={s.renameRow}
            onSubmit={(e) => {
              e.preventDefault();
              void run(renameApp, { packageName: app.packageName, label }, { title: "Nome salvo" });
            }}
          >
            <Field label="Nome no painel e no kiosk">
              <Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} required />
            </Field>
            <Button type="submit" variant="secondary" disabled={busy || !label.trim() || label.trim() === app.label}>
              Salvar nome
            </Button>
          </form>

          <section className={s.drawerSection}>
            <h3 className={s.drawerTitle}>Versões</h3>
            <Table caption={`Versões de ${app.label}`} density="compact">
              <thead>
                <tr>
                  <Th>Versão</Th>
                  <Th>Tamanho</Th>
                  <Th>Android mín.</Th>
                  <Th>Enviado</Th>
                  <Th num>Aparelhos</Th>
                  <Th>
                    <span className={s.srOnly}>Remover</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {app.versions.map((v, i) => (
                  <tr key={v.id}>
                    <Td>
                      <span className={s.mono}>{v.versionName ?? "—"}</span> <span className={s.muted}>({v.versionCode})</span>
                      {i === 0 && (
                        <Badge tone="success" className={s.inlineBadge}>
                          Mais nova
                        </Badge>
                      )}
                    </Td>
                    <Td muted>{size(v.sizeBytes)}</Td>
                    <Td muted>{v.minSdk ? `SDK ${v.minSdk}` : "—"}</Td>
                    <Td>
                      {day(v.uploadedAt)}
                      {v.uploadedBy && <div className={s.muted}>{v.uploadedBy}</div>}
                    </Td>
                    <Td num>{v.devices}</Td>
                    <Td>
                      <ConfirmDialog
                        title={`Remover a versão ${v.versionName ?? v.versionCode} de ${app.label}?`}
                        description="Ela sai do repositório. Os aparelhos não são afetados."
                        confirmLabel="Remover"
                        onConfirm={() =>
                          run(deleteAppVersion, { packageName: app.packageName, versionCode: String(v.versionCode) }, { title: "Versão removida" })
                        }
                        trigger={<Button variant="tertiary" size="sm" iconOnly icon="lixeira" label={`Remover a versão ${v.versionName ?? v.versionCode}`} />}
                      />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </section>
        </div>
      )}
    </Drawer>
  );
}

/**
 * Aplicativos no repositório da empresa (Proto-Apps): nome, versão mais nova, tamanho, envio e perfis que usam.
 * Um app abre os detalhes. No celular, cartões.
 */
export function RepoApps({ apps, narrow }: { apps: RepoApp[]; narrow: boolean }) {
  const [openPkg, setOpenPkg] = useState<string | null>(null);
  const open = apps.find((a) => a.packageName === openPkg) ?? null;

  return (
    <Card
      className={s.section}
      title={
        <span className={s.titleCount}>
          Aplicativos no repositório
          {apps.length > 0 && (
            <span className={s.count}>
              {apps.length} {apps.length === 1 ? "app" : "apps"}
            </span>
          )}
        </span>
      }
    >
      {apps.length === 0 ? (
        <EmptyState icon="pacote" title="Nenhum app no repositório ainda" center>
          Envie um APK para usar nos perfis dos aparelhos.
        </EmptyState>
      ) : narrow ? (
        <ul className={s.appCards}>
          {apps.map((a) => {
            const v = a.versions[0];
            return (
              <li key={a.packageName}>
                <button type="button" className={s.appCard} onClick={() => setOpenPkg(a.packageName)}>
                  <Icon name="pacote" size={20} className={s.appIcon} />
                  <span className={s.appCardText}>
                    <strong>{a.label}</strong>
                    <span className={s.muted}>{a.profiles.length ? a.profiles.map((p) => p.name).join(", ") : "Sem perfil"}</span>
                  </span>
                  <span className={s.appCardVersion}>
                    <span className={s.mono}>{v?.versionName ?? v?.versionCode ?? "—"}</span>
                    <span className={s.muted}>{v ? size(v.sizeBytes) : ""}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <Table caption="Aplicativos no repositório">
          <thead>
            <tr>
              <Th>Aplicativo</Th>
              <Th className={s.colVersion}>Versão</Th>
              <Th className={s.colSize}>Tamanho</Th>
              <Th className={s.colDate}>Enviado em</Th>
              <Th>Usado em</Th>
            </tr>
          </thead>
          <tbody>
            {apps.map((a) => {
              const v = a.versions[0];
              return (
                <Tr key={a.packageName} interactive onClick={() => setOpenPkg(a.packageName)}>
                  <Td>
                    <span className={s.appName}>
                      <Icon name="pacote" size={18} className={s.appIcon} />
                      <button
                        type="button"
                        className={s.nameBtn}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenPkg(a.packageName);
                        }}
                      >
                        {a.label}
                      </button>
                    </span>
                  </Td>
                  <Td mono>{v?.versionName ?? v?.versionCode ?? "—"}</Td>
                  <Td muted>{v ? size(v.sizeBytes) : "—"}</Td>
                  <Td>{v ? day(v.uploadedAt) : "—"}</Td>
                  <Td truncate>
                    <Profiles app={a} />
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      )}
      <AppDrawer key={openPkg ?? ""} app={open} onClose={() => setOpenPkg(null)} />
    </Card>
  );
}
