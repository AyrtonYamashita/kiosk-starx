"use client";

import { splitMessage, useToast } from "@/components/Toasts";
import { useId, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { FilePicker, type FilePickerHandle } from "@/components/FilePicker";
import { refreshApps, uploadToken } from "@/lib/actions";
import type { Json } from "@/lib/api";

type Status = { kind: "idle" } | { kind: "sending"; pct: number } | { kind: "error"; text: string };

/**
 * Envio de APK: o painel pede um token de uso único e o navegador manda o arquivo direto para a API
 * (a Vercel recusa corpos acima de 4,5 MB).
 */
export function UploadApk({ maxApkMb, target = "repo" }: { maxApkMb: number; target?: "repo" | "kiosk" }) {
  const fileRef = useRef<FilePickerHandle>(null);
  const pickerId = useId();
  const [label, setLabel] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const toast = useToast();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const file = fileRef.current?.file;
    if (!file) return setStatus({ kind: "error", text: "Escolha o arquivo .apk." });
    if (file.size > maxApkMb * 1024 * 1024) return setStatus({ kind: "error", text: `Arquivo maior que ${maxApkMb} MB.` });
    setStatus({ kind: "sending", pct: 0 });
    const t = await uploadToken();
    if ("error" in t) return setStatus({ kind: "error", text: t.error });
    const base = target === "kiosk" ? t.kioskUploadUrl : t.uploadUrl;
    const url = target === "repo" && label.trim() ? `${base}?label=${encodeURIComponent(label.trim())}` : base;
    // XMLHttpRequest: o fetch não informa o progresso do envio
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("content-type", "application/octet-stream");
    xhr.setRequestHeader("x-upload-token", t.token);
    xhr.upload.onprogress = (ev) => ev.lengthComputable && setStatus({ kind: "sending", pct: Math.round((ev.loaded / ev.total) * 100) });
    xhr.onerror = () => setStatus({ kind: "error", text: "Falha de rede no envio (a API recusou a origem ou está fora do ar)." });
    xhr.onload = async () => {
      let body: Json = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // resposta sem JSON (ex.: 413 do proxy)
      }
      if (xhr.status !== 200) {
        return setStatus({ kind: "error", text: body?.message ?? (xhr.status === 413 ? "Arquivo grande demais para o servidor." : `Erro HTTP ${xhr.status}.`) });
      }
      const text =
        target === "kiosk"
          ? `Recebida a ${body.pending.versionName} (${body.pending.versionCode}). Confira e toque em Publicar.`
          : body.alreadyExisted
          ? `${body.packageName} ${body.versionName ?? ""} (${body.versionCode}) já estava no repositório.`
          : `Enviado: ${body.packageName} ${body.versionName ?? ""} (${body.versionCode}).`;
      setStatus({ kind: "idle" });
      toast({ tone: "ok", ...splitMessage(text) });
      fileRef.current?.clear();
      setLabel("");
      await refreshApps();
    };
    xhr.send(file);
  }

  return (
    <form onSubmit={submit} className="stack">
      <FilePicker ref={fileRef} id={`apk-${pickerId}`} accept=".apk,application/vnd.android.package-archive" label={`Arquivo APK (até ${maxApkMb} MB)`} required />
      {target === "repo" && (
        <label className="cfg-field">
          Nome exibido nos aparelhos
          <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} placeholder="Ex.: Conferência de Carga" />
        </label>
      )}
      {status.kind === "error" && <span className="alert error small">{status.text}</span>}
      <button className="primary upload-submit" disabled={status.kind === "sending"}>
        <Upload size={18} strokeWidth={1.75} aria-hidden />
        {status.kind === "sending" ? `Enviando… ${status.pct}%` : target === "kiosk" ? "Enviar versão" : "Enviar aplicativo"}
      </button>
      {target === "repo" && <span className="muted small">
        O pacote e a versão vêm do próprio APK. Uma versão nova do mesmo app precisa ter versionCode maior e a mesma assinatura. Os aparelhos com perfis que mantêm o app
        recebem a versão nova sozinhos no próximo contato.
      </span>}
    </form>
  );
}
