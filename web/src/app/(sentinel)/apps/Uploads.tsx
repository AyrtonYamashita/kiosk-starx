"use client";

import { useState } from "react";
import { Button, Card, Field, Icon, Input, useToast } from "@/ds";
import { publishRelease } from "@/lib/actions";
import { ApkDrop } from "./ApkDrop";
import { useApkUpload } from "./useApkUpload";
import s from "./apps.module.css";

/** Cabeçalho dos cards de envio: ícone num quadrado, título e subtítulo. */
function UploadHead({ icon, title, subtitle, accent }: { icon: "pacote" | "kiosk"; title: string; subtitle: string; accent?: boolean }) {
  return (
    <span className={s.uploadHead}>
      <span className={accent ? `${s.uploadIcon} ${s.uploadIconAccent}` : s.uploadIcon} aria-hidden>
        <Icon name={icon} size={20} />
      </span>
      <span>
        <span className={s.uploadTitle}>{title}</span>
        <span className={s.uploadSub}>{subtitle}</span>
      </span>
    </span>
  );
}

/**
 * Enviar aplicativo para o repositório da empresa (Proto-Apps): o APK e o nome de exibição. O pacote e a versão vêm
 * do arquivo; o app fica disponível para incluir nos perfis.
 */
export function RepoUploadForm({ maxApkMb, onDone }: { maxApkMb: number; onDone?: () => void }) {
  const toast = useToast();
  const { send, pct, sending } = useApkUpload("repo", maxApkMb);
  const [file, setFile] = useState<File | null>(null);
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return setError("Selecione o arquivo .apk");
    setError(null);
    const r = await send(file, label);
    if (!r.ok) {
      toast.show({ tone: "danger", title: "Não foi possível enviar", message: r.error });
      return;
    }
    const b = r.body;
    const name = `${label.trim() || b.packageName} ${b.versionName ?? b.versionCode}`;
    toast.show({
      tone: "success",
      title: b.alreadyExisted ? "Já estava no repositório" : "Aplicativo enviado",
      message: b.alreadyExisted ? `${name} já estava no repositório.` : `${name} já está no repositório.`,
    });
    setFile(null);
    setLabel("");
    onDone?.();
  }

  return (
    <form onSubmit={submit} className={s.uploadForm}>
      <ApkDrop file={file} onFile={(f) => (setFile(f), setError(null))} error={error} disabled={sending} />
      <Field label="Nome de exibição" hint="O nome que aparece no painel e no kiosk. Vazio: o nome que os aparelhos mostram, ou o pacote">
        <Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} placeholder="Ex.: Recebimento" disabled={sending} />
      </Field>
      <Button type="submit" icon="subiu" loading={sending} className={s.uploadBtn}>
        {sending ? `Enviando… ${pct}%` : "Enviar aplicativo"}
      </Button>
    </form>
  );
}

export function RepoUpload({ maxApkMb }: { maxApkMb: number }) {
  return (
    <Card className={s.section} padding="none">
      <div className={s.uploadCardHead}>
        <UploadHead icon="pacote" title="Enviar aplicativo para o repositório" subtitle="Deixa um app disponível para usar nos perfis" />
      </div>
      <div className={s.uploadCardBody}>
        <RepoUploadForm maxApkMb={maxApkMb} />
      </div>
    </Card>
  );
}

/**
 * Subir APK de atualização do app do kiosk (Proto-Tenant-Apps, só a plataforma): a versão e as notas ("o que mudou",
 * se pode voltar) vêm de dentro do APK. "Liberar primeiro em piloto" publica para os pilotos logo depois de enviar;
 * desligado, a versão fica como enviada e é publicada pelo histórico.
 */
export function KioskUploadForm({ maxApkMb, pilots, onDone }: { maxApkMb: number; pilots: number; onDone?: () => void }) {
  const toast = useToast();
  const { send, pct, sending } = useApkUpload("kiosk", maxApkMb);
  const [file, setFile] = useState<File | null>(null);
  const [toPilots, setToPilots] = useState(pilots > 0);
  const pilotOn = toPilots && pilots > 0;
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return setError("Selecione o arquivo .apk");
    setError(null);
    const r = await send(file);
    if (!r.ok) {
      toast.show({ tone: "danger", title: "Não foi possível enviar", message: r.error });
      return;
    }
    const v = r.body.pending as { versionName: string; versionCode: number };
    const label = `Kiosk ${v.versionName}`;
    if (toPilots && pilots > 0) {
      const fd = new FormData();
      fd.set("kind", "kiosk");
      fd.set("channel", "pilot");
      fd.set("ref", String(v.versionCode));
      fd.set("label", label);
      const p = await publishRelease(undefined, fd);
      if (p?.error) {
        toast.show({ tone: "warning", title: "Versão enviada, mas não liberada", message: `${label} está no servidor; liberar para os pilotos falhou: ${p.error}` });
      } else {
        toast.show({ tone: "success", title: "Versão enviada", message: `${label} está em piloto para ${pilots} ${pilots === 1 ? "coletor" : "coletores"}.` });
      }
    } else {
      toast.show({ tone: "success", title: "Versão enviada", message: `${label} está no servidor. Publique pelo histórico de versões.` });
    }
    setFile(null);
    onDone?.();
  }

  return (
    <form onSubmit={submit} className={`${s.uploadForm} ${s.kioskForm}`} noValidate>
      <ApkDrop file={file} onFile={(f) => (setFile(f), setError(null))} error={error} disabled={sending} />
      <div className={s.kioskSide}>
        <p className={s.pilotHint} aria-live="polite">
          {pilots === 0
            ? "Nenhum coletor piloto: a versão fica como enviada"
            : pilotOn
              ? `Será liberada primeiro para ${pilots === 1 ? "o coletor" : `os ${pilots} coletores`} em piloto`
              : "Fica como enviada: publique pelo histórico de versões"}
        </p>
        <span className={s.kioskActions}>
          <Button
            variant="secondary"
            icon={pilotOn ? "check" : undefined}
            aria-pressed={pilotOn}
            disabled={sending || pilots === 0}
            onClick={() => setToPilots((v) => !v)}
            className={pilotOn ? `${s.pilotBtn} ${s.pilotOn}` : s.pilotBtn}
          >
            Liberar primeiro em piloto
          </Button>
          <Button type="submit" icon="enviar" loading={sending} className={s.uploadBtn}>
            {sending ? `Enviando… ${pct}%` : "Enviar versão"}
          </Button>
        </span>
      </div>
    </form>
  );
}

export function KioskUpload({ maxApkMb, pilots }: { maxApkMb: number; pilots: number }) {
  return (
    <Card className={`${s.section} ${s.kioskCard}`} padding="none">
      <div className={`${s.uploadCardHead} ${s.kioskHead}`}>
        <UploadHead icon="kiosk" accent title="Subir APK de atualização" subtitle="A versão e o que mudou são lidos do próprio arquivo, sem digitar" />
      </div>
      <div className={`${s.uploadCardBody} ${s.kioskBody}`}>
        <KioskUploadForm maxApkMb={maxApkMb} pilots={pilots} />
      </div>
    </Card>
  );
}
