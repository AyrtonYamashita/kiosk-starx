"use client";

import { useState } from "react";
import { refreshApps, uploadToken } from "@/lib/actions";
import type { Json } from "@/lib/api";

export type UploadResult = { ok: true; body: Json } | { ok: false; error: string };

/**
 * Envio de APK: o painel pede um token de uso único e o navegador manda o arquivo direto para a API (a Vercel
 * recusa corpos acima de 4,5 MB). XMLHttpRequest porque o fetch não informa o progresso do envio.
 */
export function useApkUpload(target: "repo" | "kiosk", maxApkMb: number) {
  const [pct, setPct] = useState<number | null>(null);

  async function send(file: File, label?: string): Promise<UploadResult> {
    if (file.size > maxApkMb * 1024 * 1024) return { ok: false, error: `Arquivo maior que ${maxApkMb} MB.` };
    setPct(0);
    const t = await uploadToken();
    if ("error" in t) {
      setPct(null);
      return { ok: false, error: t.error };
    }
    const base = target === "kiosk" ? t.kioskUploadUrl : t.uploadUrl;
    const url = target === "repo" && label?.trim() ? `${base}?label=${encodeURIComponent(label.trim())}` : base;
    const result = await new Promise<UploadResult>((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url);
      xhr.setRequestHeader("content-type", "application/octet-stream");
      xhr.setRequestHeader("x-upload-token", t.token);
      xhr.upload.onprogress = (ev) => ev.lengthComputable && setPct(Math.round((ev.loaded / ev.total) * 100));
      xhr.onerror = () => resolve({ ok: false, error: "Falha de rede no envio (a API recusou a origem ou está fora do ar)." });
      xhr.onload = () => {
        let body: Json = null;
        try {
          body = JSON.parse(xhr.responseText);
        } catch {
          // resposta sem JSON (ex.: 413 do proxy)
        }
        if (xhr.status !== 200) {
          resolve({ ok: false, error: body?.message ?? (xhr.status === 413 ? "Arquivo grande demais para o servidor." : `Erro HTTP ${xhr.status}.`) });
        } else resolve({ ok: true, body });
      };
      xhr.send(file);
    });
    setPct(null);
    if (result.ok) await refreshApps();
    return result;
  }

  return { send, pct, sending: pct !== null };
}
