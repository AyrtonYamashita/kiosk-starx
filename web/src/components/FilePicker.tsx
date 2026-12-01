"use client";

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { FileText, Upload } from "lucide-react";

const size = (n: number) => (n < 1_048_576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1_048_576).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`);

export type FilePickerHandle = { file: File | null; clear: () => void };

/**
 * Campo de arquivo do canvas "Apps": vazio, área tracejada com "Selecionar arquivo .apk ou arrastar aqui" (clique ou
 * arraste); com arquivo, card azul com ícone, nome em mono, tamanho e "Trocar". O <input type=file> fica escondido
 * por trás (acessível pelo rótulo e pelo teclado).
 */
export const FilePicker = forwardRef<FilePickerHandle, { id: string; accept: string; label: string; required?: boolean }>(function FilePicker(
  { id, accept, label, required },
  ref,
) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [over, setOver] = useState(false);
  useImperativeHandle(ref, () => ({
    file,
    clear: () => {
      setFile(null);
      if (input.current) input.current.value = "";
    },
  }));
  const pick = () => input.current?.click();
  return (
    <div className="file-picker">
      <span className="file-picker-label" id={`${id}-label`}>
        {label}
      </span>
      <input
        ref={input}
        id={id}
        type="file"
        accept={accept}
        required={required && !file}
        className="sr-only"
        aria-labelledby={`${id}-label`}
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
      />
      {file ? (
        <div className="file-picker-chosen">
          <span className="file-picker-ico" aria-hidden>
            <FileText size={20} strokeWidth={1.75} />
          </span>
          <span className="file-picker-name">
            <span className="mono">{file.name}</span>
            <span className="muted small">{size(file.size)}</span>
          </span>
          <button type="button" className="link-button strong" onClick={pick}>
            Trocar
          </button>
        </div>
      ) : (
        <button
          type="button"
          className={`file-picker-drop${over ? " over" : ""}`}
          onClick={pick}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            const f = e.dataTransfer.files?.[0];
            if (f && input.current) {
              const dt = new DataTransfer();
              dt.items.add(f);
              input.current.files = dt.files;
              setFile(f);
            }
          }}
        >
          <Upload size={20} strokeWidth={1.75} aria-hidden />
          <span>
            <strong>Selecionar arquivo .apk</strong> ou arrastar aqui
          </span>
        </button>
      )}
    </div>
  );
});
