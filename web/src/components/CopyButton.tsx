"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Copia um texto (ex.: código de cadastro) e confirma com um visto por 2 s. */
export function CopyButton({ text, label = "Copiar" }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={ok ? "Copiado" : `${label} ${text}`}
      title={ok ? "Copiado" : label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setOk(true);
          window.setTimeout(() => setOk(false), 2000);
        } catch {
          /* sem permissão de área de transferência: o código continua à vista para copiar à mão */
        }
      }}
    >
      {ok ? <Check size={16} strokeWidth={2} aria-hidden /> : <Copy size={16} strokeWidth={1.75} aria-hidden />}
    </button>
  );
}
