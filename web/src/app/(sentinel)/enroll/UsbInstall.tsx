"use client";

import { useState } from "react";
import { Badge, Button, Card, EmptyState, Field, Icon, Input, Segmented, Select, useToast } from "@/ds";
import type { Enrollment, Release } from "@/lib/api";
import { useClientValue } from "@/lib/client";
import s from "./enroll.module.css";

const PKG = "com.pstarx.kiosk";
const ADMIN = `${PKG}/.admin.AdminReceiver`;
const REMOTE_APK = "/data/local/tmp/starx-kiosk.apk";
/** Android mínimo do app (minSdk do build): 28 = Android 9. */
const MIN_SDK = 28;

/** Erros do `pm install` → mensagem para quem está instalando. */
function installError(out: string): string {
  if (/INSTALL_FAILED_OLDER_SDK/.test(out)) return "o Android deste aparelho é antigo demais para o app (precisa do Android 9 ou mais novo)";
  if (/INSTALL_FAILED_UPDATE_INCOMPATIBLE|INSTALL_FAILED_SIGNATURE|INCONSISTENT_CERTIFICATES/.test(out))
    return "já existe um Sentinel MDM instalado com outra assinatura (ex.: um build de teste). Remova o app do aparelho e tente de novo";
  if (/INSTALL_FAILED_INSUFFICIENT_STORAGE/.test(out)) return "sem espaço no aparelho para instalar o app";
  if (/INSTALL_FAILED_VERIFICATION_FAILURE|INSTALL_FAILED_ABORTED/.test(out))
    return "o aparelho recusou a instalação (Play Protect ou confirmação na tela). Se aparecer o aviso no coletor, toque em Instalar mesmo assim e tente de novo";
  if (/INSTALL_FAILED_VERSION_DOWNGRADE/.test(out)) return "o aparelho já tem uma versão mais nova do app";
  return `pm install: ${out}`;
}

type StepState = "wait" | "run" | "ok" | "fail" | "skip";
type Step = { key: string; label: string; state: StepState; detail?: string };

const STEPS: { key: string; label: string }[] = [
  { key: "connect", label: "Conectar e autorizar a depuração USB" },
  { key: "check", label: "Conferir o aparelho (contas e Device Owner)" },
  { key: "download", label: "Baixar o app do servidor e conferir o SHA-256" },
  { key: "install", label: "Instalar o app" },
  { key: "owner", label: "Tornar o app Device Owner" },
  { key: "overlay", label: "Liberar o gesto no canto (sobrepor a outros apps)" },
  { key: "verifier", label: "Desligar a verificação do Play Protect (atualização automática)" },
  { key: "enroll", label: "Definir o PIN, aplicar a configuração inicial e cadastrar no painel" },
];

const BADGE: Record<StepState, { tone: "neutral" | "info" | "success" | "danger"; icon?: "ponto" | "sincronizar" | "check" | "fechar"; text: string }> = {
  wait: { tone: "neutral", text: "Aguardando" },
  run: { tone: "info", icon: "sincronizar", text: "Em andamento" },
  ok: { tone: "success", text: "Concluído" },
  fail: { tone: "danger", text: "Falhou" },
  skip: { tone: "neutral", icon: "check", text: "Não precisou" },
};

function b64(text: string) {
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)));
}

async function sha256Hex(data: Uint8Array) {
  const d = await crypto.subtle.digest("SHA-256", data as BufferSource);
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}


/**
 * Cadastro via cabo USB (Proto-Cadastro), direto do navegador (WebUSB, Chrome ou Edge no computador): faz o mesmo que
 * os comandos de ADB, em 8 passos: conecta, confere, baixa e confere o APK, instala, Device Owner, sobreposição,
 * Play Protect e, por fim, PIN, configuração inicial e cadastro com o código escolhido.
 */
export function UsbInstall({
  codes,
  chosen: enrollment,
  onChoose,
  release,
}: {
  codes: Enrollment[];
  chosen: Enrollment | null;
  onChoose: (id: string) => void;
  release: Release | null;
}) {
  const toast = useToast();
  const [pin, setPin] = useState("");
  const [disableVerifier, setDisableVerifier] = useState(true);
  const [steps, setSteps] = useState<Step[]>(STEPS.map((x) => ({ ...x, state: "wait" })));
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string; name?: string } | null>(null);
  // só no navegador (no servidor não há navigator): evita divergência na hidratação
  const supported = useClientValue<boolean | null>(() => "usb" in navigator, null);
  const done = steps.filter((x) => x.state === "ok" || x.state === "skip").length;

  const set = (key: string, state: StepState, detail?: string) => setSteps((list) => list.map((x) => (x.key === key ? { ...x, state, detail } : x)));
  const reset = () => {
    setSteps(STEPS.map((x) => ({ ...x, state: "wait" })));
    setResult(null);
  };

  async function run() {
    if (!release) return;
    if (!enrollment) return;
    if (!/^\d{4,12}$/.test(pin)) {
      setResult({ ok: false, text: "Informe o PIN de administrador do aparelho (4 a 12 números)." });
      return;
    }
    setRunning(true);
    setResult(null);
    setSteps(STEPS.map((s) => ({ ...s, state: "wait" })));
    let current = "connect";
    let adb: import("@yume-chan/adb").Adb | undefined;
    try {
      const [{ Adb, AdbDaemonTransport }, { AdbDaemonWebUsbDeviceManager, AdbDaemonWebUsbDevice }, { default: AdbWebCredentialStore }, { ReadableStream }] =
        await Promise.all([import("@yume-chan/adb"), import("@yume-chan/adb-daemon-webusb"), import("@yume-chan/adb-credential-web"), import("@yume-chan/stream-extra")]);

      // 1. conectar
      set("connect", "run", "Escolha o coletor na janela do navegador. No coletor, toque em Permitir quando pedir.");
      const manager = AdbDaemonWebUsbDeviceManager.BROWSER;
      if (!manager) throw new Error("este navegador não tem WebUSB: use o Chrome ou o Edge no computador");
      const device = await manager.requestDevice();
      if (!device) throw new Error("nenhum aparelho escolhido");
      let connection;
      try {
        connection = await device.connect();
      } catch (e) {
        if (e instanceof AdbDaemonWebUsbDevice.DeviceBusyError) {
          throw new Error("o USB do coletor está em uso por outro programa: feche o Android Studio e rode \"adb kill-server\" no computador");
        }
        throw e;
      }
      const transport = await AdbDaemonTransport.authenticate({ serial: device.serial, connection, credentialStore: new AdbWebCredentialStore("Sentinel MDM") });
      adb = new Adb(transport);
      const sh = (cmd: string) => adb!.subprocess.noneProtocol.spawnWaitText(cmd).then((t) => t.trim());
      const model = `${await adb.getProp("ro.product.manufacturer")} ${await adb.getProp("ro.product.model")}`;
      const androidVersion = await adb.getProp("ro.build.version.release");
      const sdk = Number(await adb.getProp("ro.build.version.sdk"));
      set("connect", "ok", `${model} · Android ${androidVersion} · serial ${device.serial}`);
      if (sdk && sdk < MIN_SDK) throw new Error(`este aparelho tem Android ${androidVersion} (SDK ${sdk}); o Sentinel MDM precisa do Android 9 (SDK ${MIN_SDK}) ou mais novo`);

      // 2. conferir
      current = "check";
      set("check", "run");
      // `dpm list-owners` não existe no Android 10 (responde com a ajuda do comando); o dumpsys funciona em todas as
      // versões: "Device Owner:" seguido de "admin=ComponentInfo{pacote/classe}" só quando há um dono
      const policy = await sh("dumpsys device_policy");
      const owner = /Device Owner:[\s\S]*?admin=ComponentInfo\{([^/}]+)\//.exec(policy)?.[1] ?? null;
      const ownerIsUs = owner === PKG;
      if (owner && !ownerIsUs) {
        throw new Error(`o aparelho já tem outro Device Owner: ${owner}. Ele precisa ser removido (ou o aparelho resetado) antes.`);
      }
      const accounts = await sh("dumpsys account | grep -c 'Account {'");
      const hasAccounts = Number(accounts) > 0;
      if (!ownerIsUs && hasAccounts) {
        throw new Error("o aparelho tem contas (Google, Samsung etc.). Remova as contas em Configurações → Contas, ou faça o reset de fábrica e pule as contas.");
      }
      set("check", "ok", ownerIsUs ? "o Sentinel MDM já é Device Owner: só atualiza e cadastra" : "sem contas e sem Device Owner");

      // 3. baixar
      current = "download";
      set("download", "run");
      const res = await fetch(`/kiosk-apk/${release.file}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`o painel não entregou o APK (HTTP ${res.status})`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      const sha = await sha256Hex(bytes);
      if (sha !== release.sha256) throw new Error("SHA-256 do APK não confere com o publicado: instalação cancelada");
      set("download", "ok", `${release.versionName} (${release.versionCode}) · ${Math.round(bytes.length / 1024)} KB`);

      // 4. instalar
      current = "install";
      set("install", "run", "Se aparecer o aviso do Play Protect no coletor, toque em Instalar mesmo assim.");
      const sync = await adb.sync();
      try {
        await sync.write({
          filename: REMOTE_APK,
          file: new ReadableStream<Uint8Array>({
            start(c) {
              c.enqueue(bytes);
              c.close();
            },
          }),
        });
      } finally {
        await sync.dispose();
      }
      const install = await sh(`pm install -r ${REMOTE_APK}`);
      await sh(`rm -f ${REMOTE_APK}`);
      if (!/Success/.test(install)) throw new Error(installError(install));
      set("install", "ok");

      // 5. Device Owner
      current = "owner";
      if (ownerIsUs) {
        set("owner", "skip");
      } else {
        set("owner", "run");
        const out = await sh(`dpm set-device-owner ${ADMIN}`);
        if (!/Success/i.test(out)) throw new Error(out.includes("accounts") ? "o Android recusou: há contas no aparelho" : out);
        set("owner", "ok");
      }

      // 6. sobreposição
      current = "overlay";
      set("overlay", "run");
      await sh(`appops set ${PKG} SYSTEM_ALERT_WINDOW allow`);
      set("overlay", "ok");

      // 7. Play Protect: sem isso, aparelhos com serviços do Google recusam a atualização automática do app
      //    (instalação sem ninguém na tela para tocar em "Instalar mesmo assim")
      current = "verifier";
      const hasPlay = (await sh("pm list packages com.android.vending")).includes("package:com.android.vending");
      if (!hasPlay) {
        set("verifier", "skip", "sem serviços do Google (Play Protect não existe neste aparelho)");
      } else if (!disableVerifier) {
        set("verifier", "skip", "mantido ligado: atualizações do app terão de ser feitas pelo cabo");
      } else {
        set("verifier", "run");
        await sh("settings put global package_verifier_enable 0");
        await sh("settings put global verifier_verify_adb_installs 0");
        const now = await sh("settings get global package_verifier_enable");
        if (now !== "0") throw new Error(`o Android não aceitou desligar a verificação (package_verifier_enable=${now})`);
        set("verifier", "ok", "verificação desligada: o app se atualiza sozinho");
      }

      // 8. PIN, configuração inicial e cadastro (o receptor de ADB do app)
      current = "enroll";
      set("enroll", "run");
      const receiver = `am broadcast -n ${PKG}/.adb.AdbConfigReceiver -a ${PKG}.CONFIG --es pin ${pin}`;
      if (enrollment.initialConfig) {
        const out = await sh(`${receiver} --es config_b64 ${b64(JSON.stringify(enrollment.initialConfig))}`);
        if (!/"ok":true/.test(out)) throw new Error(`configuração inicial: ${out}`);
      }
      const out = await sh(`${receiver} --es enroll_url ${enrollment.serverUrl} --es enroll_code ${enrollment.code}`);
      if (!/"ok":true/.test(out)) {
        const msg = /"error":"([^"]*)"/.exec(out)?.[1] ?? out;
        throw new Error(msg);
      }
      const name = /"name":"([^"]*)"/.exec(out)?.[1];
      set("enroll", "ok", name ? `cadastrado como "${name}"` : undefined);
      setResult({ ok: true, text: name ? `Aparelho cadastrado no painel como ${name}.` : "Aparelho cadastrado no painel.", name });
      toast.show({ tone: "success", title: "Aparelho cadastrado", message: name ? `${name} já aparece no painel.` : "Ele já aparece no painel." });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // o usuário fechou a janela de escolha do aparelho
      const canceled = e instanceof DOMException && e.name === "NotFoundError";
      set(current, "fail", canceled ? "nenhum aparelho escolhido" : msg);
      setResult({ ok: false, text: canceled ? "Nenhum aparelho escolhido." : msg });
    } finally {
      await adb?.close().catch(() => undefined);
      setRunning(false);
    }
  }


  if (!release || codes.length === 0) {
    return (
      <Card>
        <EmptyState icon="cabo" title={!release ? "Nenhum APK publicado no servidor" : "Nenhum código ativo"} center>
          {!release ? "Publique o app do kiosk para instalar por cabo USB." : "Crie um código na aba Código: o aparelho é cadastrado com ele."}
        </EmptyState>
      </Card>
    );
  }

  return (
    <div className={s.methodGrid}>
      <Card title="Cadastro via cabo USB" className={s.methodCard}>
        {supported === false && (
          <p className={s.notice} role="status">
            <Icon name="alerta" size={16} />
            <span>Este navegador não fala com USB. Abra o painel no Chrome ou no Edge, no computador onde o aparelho está conectado.</span>
          </p>
        )}
        <div className={s.methodFields}>
          <Field label="Código" hint={enrollment ? `${enrollment.profileName ? `Perfil ${enrollment.profileName}` : "Sem perfil"} · ${enrollment.kind === "phone" ? "celular" : "coletor"}` : undefined}>
            <Select value={enrollment?.id ?? ""} onChange={(e) => onChoose(e.target.value)} disabled={running}>
              {codes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.code}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="PIN do aparelho" hint="4 a 12 números. É pedido para sair do modo kiosk (5 toques no canto). Se o aparelho já tem o app com PIN, use o mesmo.">
            <Input
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              inputMode="numeric"
              maxLength={12}
              placeholder="Somente números"
              mono
              autoComplete="off"
              disabled={running}
            />
          </Field>
          <Field label="Verificação do Play Protect" hint="Ligada, ela recusa as atualizações automáticas do app (não há ninguém para tocar em Instalar mesmo assim). Se o Android não aceitar pelo painel, desative no celular: Play Store, Play Protect.">
            <Segmented
              label="Verificação do Play Protect"
              value={disableVerifier ? "painel" : "celular"}
              onChange={(v) => setDisableVerifier(v === "painel")}
              disabled={running}
              options={[
                { value: "painel", label: "Desativar pelo painel" },
                { value: "celular", label: "Desativo no celular" },
              ]}
            />
          </Field>
        </div>
        <details className={s.before}>
          <summary>Antes de começar</summary>
          <ol>
            <li>No aparelho: Configurações, Sobre o telefone, toque 7 vezes em Número da versão; depois Opções do desenvolvedor, Depuração USB ligada.</li>
            <li>Feche o Android Studio e outros programas de ADB no computador (eles prendem o USB).</li>
            <li>O aparelho precisa estar sem contas (Google etc.) e sem outro Device Owner: de preferência, recém-resetado.</li>
          </ol>
        </details>
        <p className={s.connectHint}>
          <Icon name="info" size={16} />
          Conecte o aparelho por cabo USB e mantenha a tela desbloqueada.
        </p>
        <Button onClick={run} loading={running} disabled={supported === false || !enrollment} icon="cabo" className={s.startBtn}>
          {running ? "Instalando…" : "Iniciar instalação"}
        </Button>
      </Card>

      <Card
        title="Passo a passo da instalação"
        className={s.methodCard}
        actions={
          <span className={s.stepCount} aria-live="polite">
            {done} de {STEPS.length} concluídos
          </span>
        }
      >
        <ol className={s.steps}>
          {steps.map((x, i) => {
            const b = BADGE[x.state];
            return (
              <li key={x.key} className={s.step} data-state={x.state}>
                <span className={s.stepN} aria-hidden>
                  {x.state === "ok" || x.state === "skip" ? <Icon name="check" size={14} /> : i + 1}
                </span>
                <span className={s.stepText}>
                  <span className={s.stepLabel}>{x.label}</span>
                  {x.detail && <span className={x.state === "fail" ? s.stepFail : s.stepDetail}>{x.detail}</span>}
                </span>
                <Badge tone={b.tone} icon={b.icon} className={s.stepBadge}>
                  {b.text}
                </Badge>
              </li>
            );
          })}
        </ol>
        {result && (
          <div className={result.ok ? s.resultOk : s.resultBad} role={result.ok ? "status" : "alert"}>
            <Icon name={result.ok ? "sucesso" : "erro"} size={18} />
            <span>{result.text}</span>
            {result.ok && (
              <Button variant="secondary" size="sm" onClick={reset}>
                Cadastrar outro aparelho
              </Button>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
