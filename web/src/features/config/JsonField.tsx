"use client";

import { useRef, type CSSProperties, type ReactNode } from "react";
import { Icon } from "@/ds";
import s from "./JsonField.module.css";

/** Resultado da conferência do JSON: válido, vazio ou o erro com a linha. */
export function checkJson(text: string): { ok: true } | { ok: false; message: string; line: number | null } | null {
  if (!text.trim()) return null;
  try {
    const v = JSON.parse(text);
    return typeof v === "object" && v !== null && !Array.isArray(v) ? { ok: true } : { ok: false, message: "precisa ser um objeto ({ … })", line: null };
  } catch (e) {
    const raw = (e as Error).message;
    const line = /line (\d+)/.exec(raw)?.[1] ?? lineAt(text, Number(/position (\d+)/.exec(raw)?.[1] ?? NaN));
    return { ok: false, message: `${line ? `Linha ${line}: ` : ""}${explain(raw)}`, line: line ? Number(line) : null };
  }
}

function lineAt(text: string, pos: number) {
  return Number.isFinite(pos) ? String(text.slice(0, pos).split("\n").length) : null;
}

/** As mensagens do JSON.parse do navegador vêm em inglês: as mais comuns em português. */
function explain(raw: string) {
  if (/after property value|after array element/i.test(raw)) return "esperado vírgula depois do valor";
  if (/double-quoted property name/i.test(raw)) return "esperado um nome entre aspas (sobrou vírgula?)";
  if (/Unexpected end|Unterminated/i.test(raw)) return "o JSON termina antes de fechar";
  if (/after property name/i.test(raw)) return "esperado dois-pontos depois do nome";
  if (/Bad control character/i.test(raw)) return "quebra de linha dentro de um texto";
  if (/Unexpected non-whitespace/i.test(raw)) return "sobrou conteúdo depois do fim";
  if (/Unexpected token|not valid JSON/i.test(raw)) return "caractere inesperado";
  return "JSON inválido";
}

/**
 * Editor de JSON: números de linha, conferência na hora (válido ou a linha do erro, marcada na margem) e a contagem de
 * linhas. Com `name`, o texto vai no formulário. `end`: ações no rodapé (ex.: Formatar).
 */
export function JsonField({
  name,
  value,
  onChange,
  placeholder,
  label,
  emptyText = "Vazio",
  okText = "JSON válido",
  minRows = 8,
  maxRows = 14,
  end,
}: {
  name?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  label: string;
  emptyText?: string;
  okText?: string;
  minRows?: number;
  maxRows?: number;
  end?: ReactNode;
}) {
  const gutter = useRef<HTMLDivElement>(null);
  const shownText = value || placeholder || "";
  const lines = Math.max(1, shownText.split("\n").length);
  const state = checkJson(value);
  return (
    <div className={s.json}>
      <div
        className={s.jsonBox}
        data-invalid={state && !state.ok ? "" : undefined}
        style={{ "--gutter": `${String(lines).length * 8 + 28}px` } as CSSProperties}
      >
        <div ref={gutter} className={s.jsonGutter} aria-hidden>
          {Array.from({ length: lines }, (_, i) => (
            <span key={i} data-bad={state && !state.ok && state.line === i + 1 ? "" : undefined}>
              {i + 1}
            </span>
          ))}
        </div>
        <textarea
          name={name}
          className={s.jsonText}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          onScroll={(e) => {
            if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
          }}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          rows={Math.min(maxRows, Math.max(minRows, lines))}
          aria-label={label}
          aria-invalid={state && !state.ok ? true : undefined}
        />
      </div>
      <div className={s.jsonFoot}>
        {state ? (
          <span className={state.ok ? s.jsonOk : s.jsonBad} role={state.ok ? undefined : "alert"}>
            <Icon name={state.ok ? "sucesso" : "erro"} size={16} />
            {state.ok ? okText : state.message}
          </span>
        ) : (
          <span className={s.muted}>{emptyText}</span>
        )}
        <span className={s.jsonEnd}>
          {end}
          <span className={s.muted}>
            {value ? lines : 0} {value && lines === 1 ? "linha" : "linhas"}
          </span>
        </span>
      </div>
    </div>
  );
}
