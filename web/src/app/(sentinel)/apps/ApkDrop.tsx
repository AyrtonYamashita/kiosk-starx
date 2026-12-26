"use client";

import { useId, useRef, useState } from "react";
import { Button, Icon } from "@/ds";
import { size } from "./format";
import s from "./apps.module.css";

/**
 * Área do arquivo .apk (Proto-Apps): tocar escolhe, arrastar solta. Escolhido, mostra o nome e o tamanho, com trocar
 * e tirar. Erro (sem arquivo, outro tipo) em vermelho embaixo.
 */
export function ApkDrop({
  file,
  onFile,
  error,
  disabled,
  label = "Arquivo .apk",
}: {
  file: File | null;
  onFile: (f: File | null) => void;
  error?: string | null;
  disabled?: boolean;
  label?: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [wrongType, setWrongType] = useState(false);
  const take = (f: File | undefined | null) => {
    if (!f) return;
    const ok = /\.apk$/i.test(f.name) || f.type === "application/vnd.android.package-archive";
    setWrongType(!ok);
    onFile(ok ? f : null);
  };
  const msg = wrongType ? "Escolha um arquivo .apk" : error;
  return (
    <div className={s.drop}>
      <label htmlFor={id} className={s.dropLabel}>
        {label}
      </label>
      <input
        ref={input}
        id={id}
        type="file"
        accept=".apk,application/vnd.android.package-archive"
        className={s.dropInput}
        disabled={disabled}
        aria-invalid={msg ? true : undefined}
        aria-describedby={msg ? `${id}-err` : undefined}
        onChange={(e) => {
          take(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {file ? (
        <div className={s.dropFile}>
          <span className={s.dropIcon} aria-hidden>
            <Icon name="pacote" size={20} />
          </span>
          <span className={s.dropText}>
            <strong>{file.name}</strong>
            <span>{size(file.size)}, pronto para enviar</span>
          </span>
          <Button variant="tertiary" size="sm" disabled={disabled} onClick={() => input.current?.click()}>
            Trocar
          </Button>
          <Button variant="tertiary" size="sm" iconOnly icon="fechar" label="Tirar o arquivo" disabled={disabled} onClick={() => onFile(null)} />
        </div>
      ) : (
        <button
          type="button"
          className={s.dropZone}
          data-over={over ? "" : undefined}
          data-invalid={msg ? "" : undefined}
          disabled={disabled}
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            take(e.dataTransfer.files?.[0]);
          }}
        >
          <Icon name="subiu" size={20} />
          <span className={s.dropText}>
            <strong>Selecionar arquivo .apk</strong>
            <span>Toque para escolher ou arraste para cá</span>
          </span>
        </button>
      )}
      {msg && (
        <span id={`${id}-err`} className={s.dropError} role="alert">
          <Icon name="erro" size={14} /> {msg}
        </span>
      )}
    </div>
  );
}
