"use client";

import { Button, DetailRow, DetailSection, Drawer } from "@/ds";
import type { Enrollment, Release } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { CodeStatus, CopyCode, RevokeCode } from "./CodeList";
import type { Method } from "./EnrollView";
import s from "./enroll.module.css";

/** Texto em base64 (UTF-8), como o receptor de ADB do app espera a configuração. */
function b64(text: string) {
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)));
}

/** Bloco de comandos com copiar. */
function Commands({ text, label }: { text: string; label: string }) {
  return (
    <div className={s.cmd}>
      <pre className={s.cmdText} aria-label={label}>
        {text}
      </pre>
      <CopyText text={text} label={label} />
    </div>
  );
}

function CopyText({ text, label }: { text: string; label: string }) {
  return (
    <Button
      variant="tertiary"
      size="sm"
      iconOnly
      icon="copiar"
      label={`Copiar: ${label}`}
      className={s.cmdCopy}
      onClick={() => void navigator.clipboard.writeText(text)}
    />
  );
}

/**
 * Detalhes de um código (o antigo /enroll/<id>): situação, usos, perfil, validade, a configuração inicial e os
 * caminhos de instalação: no aparelho que já tem o app, por ADB, por depuração Wi-Fi, ou levar o código para as abas
 * de cabo USB e QR Code.
 */
export function CodeDrawer({
  enrollment: e,
  release,
  narrow,
  onClose,
  onUse,
}: {
  enrollment: Enrollment | null;
  release: Release | null;
  narrow: boolean;
  onClose: () => void;
  onUse: (id: string, m: Method) => void;
}) {
  const open = !!e;
  const active = e?.status === "active";
  const apkUrl = e && release ? `${e.serverUrl}/apks/${release.file}` : "<APK>";
  const receiver = "adb shell am broadcast -n com.pstarx.kiosk/.adb.AdbConfigReceiver -a com.pstarx.kiosk.CONFIG --es pin <PIN>";
  const adb = e ? `${receiver} --es enroll_url ${e.serverUrl} --es enroll_code ${e.code}` : "";
  const wifi = e
    ? [
        "# 1) ligar a conexão (troque IP e portas pelos do aparelho)",
        "#    Android 11+: Opções do desenvolvedor → Depuração por Wi-Fi → Parear com código",
        "adb pair <IP>:<PORTA-DE-PAREAMENTO>",
        "adb connect <IP>:<PORTA>",
        "#    Android 10: uma vez com o cabo USB, depois pode tirar o cabo",
        "#    adb tcpip 5555   e então   adb connect <IP>:5555",
        "",
        "# 2) instalar e configurar",
        `curl -fLo starx-kiosk.apk ${apkUrl}`,
        "adb install -r starx-kiosk.apk",
        "adb shell dpm set-device-owner com.pstarx.kiosk/.admin.AdminReceiver",
        "adb shell appops set com.pstarx.kiosk SYSTEM_ALERT_WINDOW allow",
        ...(e.initialConfig ? [`${receiver} --es config_b64 ${b64(JSON.stringify(e.initialConfig))}`] : []),
        adb,
      ].join("\n")
    : "";

  return (
    <Drawer
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={e?.name ?? "Código"}
      description={e ? <span className={s.drawerCode}>{e.code}</span> : undefined}
      width={560}
      footer={
        e && active ? (
          <div className={s.drawerFoot}>
            <RevokeCode e={e} />
            {!narrow && (
              <span className={s.drawerUse}>
                <Button variant="secondary" icon="cabo" disabled={!release} onClick={() => onUse(e.id, "usb")}>
                  Instalar por cabo USB
                </Button>
                <Button variant="secondary" icon="qrcode" disabled={!release} onClick={() => onUse(e.id, "qr")}>
                  Gerar QR Code
                </Button>
              </span>
            )}
          </div>
        ) : undefined
      }
    >
      {e && (
        <div className={s.drawerBody}>
          <DetailSection title="Código">
            <DetailRow label="Código" mono>
              <span className={s.codeCell}>
                {e.code}
                <CopyCode code={e.code} />
              </span>
            </DetailRow>
            <DetailRow label="Situação">
              <CodeStatus status={e.status} />
            </DetailRow>
            <DetailRow label="Tipo">{e.kind === "phone" ? "Celular" : "Coletor"}</DetailRow>
            <DetailRow label="Usos">
              {e.uses}
              {e.maxUses !== null ? ` de ${e.maxUses}` : " (sem limite)"}
            </DetailRow>
            <DetailRow label="Aparelhos hoje">{e.devices}</DetailRow>
            <DetailRow label="Perfil">{e.profileName ?? <span className={s.muted}>Nenhum</span>}</DetailRow>
            <DetailRow label="Validade">{e.expiresAt ? dateTime(e.expiresAt) : <span className={s.muted}>Sem validade</span>}</DetailRow>
            <DetailRow label="Criado">{dateTime(e.createdAt)}</DetailRow>
            <DetailRow label="Servidor" mono>
              {e.serverUrl}
            </DetailRow>
          </DetailSection>

          {e.initialConfig ? (
            <section className={s.drawerSection}>
              <h3 className={s.drawerTitle}>Configuração avançada</h3>
              <p className={s.hint}>Vai junto no cadastro (e no QR Code), por cima do perfil.</p>
              <Commands text={JSON.stringify(e.initialConfig, null, 2)} label="Configuração avançada" />
            </section>
          ) : null}

          {active && (
            <>
              <section className={s.drawerSection}>
                <h3 className={s.drawerTitle}>Aparelho que já tem o app</h3>
                <p className={s.hint}>
                  No aparelho: 5 toques no canto, PIN, <strong>Avançado</strong>, <strong>Painel</strong>, e informe o servidor e o código. Ou por ADB, com o PIN do
                  aparelho no lugar de &lt;PIN&gt;:
                </p>
                <Commands text={adb} label="Comando de cadastro por ADB" />
              </section>
              <section className={s.drawerSection}>
                <h3 className={s.drawerTitle}>Instalar por depuração Wi-Fi</h3>
                <p className={s.hint}>
                  O navegador não abre ADB por Wi-Fi, só por USB. Rode estes comandos num computador com o ADB instalado, na mesma rede do aparelho, trocando
                  &lt;PIN&gt; pelo PIN de administrador que o aparelho vai ter.
                </p>
                <Commands text={wifi} label="Comandos de instalação por Wi-Fi" />
              </section>
            </>
          )}
        </div>
      )}
    </Drawer>
  );
}
