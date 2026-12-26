"use client";

import clsx from "clsx";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Icon, type IconName } from "../icons/Icon";
import s from "./Controls.module.css";

type ChoiceProps = Omit<ComponentProps<"input">, "type"> & {
  label: ReactNode;
  /** texto de apoio embaixo do rótulo */
  hint?: ReactNode;
  invalid?: boolean;
};

function Label({ label, hint }: { label: ReactNode; hint?: ReactNode }) {
  return (
    <span>
      {label}
      {hint && <span className={s.hint}>{hint}</span>}
    </span>
  );
}

/** Caixa de seleção. indeterminate: parte dos itens marcada (cabeçalho de tabela). */
export function Checkbox({
  label,
  hint,
  invalid,
  indeterminate,
  className,
  ...rest
}: Omit<ChoiceProps, "label"> & { indeterminate?: boolean } &
  /** sem rótulo visível (tabela): passe aria-label */
  ({ label: ReactNode } | { label?: undefined; "aria-label": string })) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = !!indeterminate;
  }, [indeterminate]);
  return (
    <label className={clsx(s.choice, className)}>
      <input
        ref={ref}
        type="checkbox"
        className={s.native}
        aria-invalid={invalid || undefined}
        {...rest}
      />
      <span className={s.box} aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
        <span className={s.dash} />
      </span>
      {label != null && <Label label={label} hint={hint} />}
    </label>
  );
}

export function Radio({
  label,
  hint,
  className,
  ...rest
}: Omit<ChoiceProps, "invalid">) {
  return (
    <label className={clsx(s.choice, className)}>
      <input type="radio" className={s.native} {...rest} />
      <span className={s.dot} aria-hidden="true">
        <i />
      </span>
      <Label label={label} hint={hint} />
    </label>
  );
}

/** Grupo de radios ou caixas com legenda (fieldset). */
export function ChoiceGroup({
  legend,
  row,
  className,
  children,
}: {
  legend: ReactNode;
  row?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className={clsx(s.group, row && s.groupRow, className)}>
      <legend className={s.legend}>{legend}</legend>
      {children}
    </fieldset>
  );
}

/** Chave liga/desliga: efeito imediato (sem botão Salvar). end: chave à direita, rótulo à esquerda (listas de ajustes). */
export function Switch({
  label,
  hint,
  end,
  className,
  ...rest
}: Omit<ChoiceProps, "invalid"> & { end?: boolean }) {
  return (
    <label className={clsx(s.choice, end && s.switchEnd, className)}>
      <input type="checkbox" role="switch" className={s.native} {...rest} />
      <span className={s.track} aria-hidden="true">
        <i />
      </span>
      <Label label={label} hint={hint} />
    </label>
  );
}

export type SegmentedOption<T extends string> = {
  value: T;
  label: ReactNode;
  icon?: IconName;
  disabled?: boolean;
};

/** Controle segmentado: de 2 a 4 visões do mesmo conteúdo. A opção escolhida ganha peso 600, não só cor. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  defaultValue,
  onChange,
  name,
  size = "md",
  disabled,
  className,
}: {
  /** nome do grupo para o leitor de tela */
  label: string;
  options: SegmentedOption<T>[];
  value?: T;
  defaultValue?: T;
  onChange?: (value: T) => void;
  name?: string;
  size?: "sm" | "md";
  disabled?: boolean;
  className?: string;
}) {
  const auto = useId();
  const [inner, setInner] = useState<T | undefined>(
    defaultValue ?? options[0]?.value,
  );
  const current = value ?? inner;
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === current),
  );
  const style = { "--n": options.length, "--i": index } as CSSProperties;
  // o Chrome marca a opção clicada como foco visível (o clique passa pelo rótulo); o anel fica só para o teclado
  const [pointer, setPointer] = useState(false);
  return (
    // div com role (e não fieldset): o Chrome não estica o conteúdo de um fieldset em grade e as opções ficavam baixas
    <div
      role="radiogroup"
      className={clsx(
        s.seg,
        size === "sm" && s.segSm,
        disabled && s.segDisabled,
        className,
      )}
      style={style}
      aria-label={label}
      aria-disabled={disabled || undefined}
      data-pointer={pointer || undefined}
      onPointerDown={() => setPointer(true)}
      onKeyDown={() => setPointer(false)}
      onBlur={(e) =>
        !e.currentTarget.contains(e.relatedTarget) && setPointer(false)
      }
    >
      <span className={s.thumb} aria-hidden="true" />
      {options.map((o) => (
        <label key={o.value} className={s.segOption}>
          <input
            type="radio"
            name={name ?? auto}
            value={o.value}
            checked={current === o.value}
            disabled={disabled || o.disabled}
            onChange={() => {
              setInner(o.value);
              onChange?.(o.value);
            }}
          />
          {o.icon && <Icon name={o.icon} size={16} />}
          {o.label}
        </label>
      ))}
    </div>
  );
}

/** Slider: setas, Home e End pelo teclado; balão com o valor no hover, foco e arrasto. */
export function Slider({
  label,
  value,
  defaultValue,
  min = 0,
  max = 100,
  step = 1,
  format = (v) => String(v),
  scale,
  onChange,
  name,
  disabled,
  className,
  id,
}: {
  label: ReactNode;
  value?: number;
  defaultValue?: number;
  min?: number;
  max?: number;
  step?: number;
  format?: (v: number) => string;
  /** legenda das pontas; padrão: valores mínimo e máximo formatados */
  scale?: [ReactNode, ReactNode] | false;
  onChange?: (v: number) => void;
  name?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
}) {
  const auto = useId();
  const inputId = id ?? auto;
  const [inner, setInner] = useState(defaultValue ?? min);
  const v = value ?? inner;
  const r = max === min ? 0 : (v - min) / (max - min);
  const style = {
    "--p": `${(r * 100).toFixed(2)}%`,
    "--r": r.toFixed(4),
  } as CSSProperties;
  const text = format(v);
  return (
    <div className={clsx(s.sliderField, className)}>
      <div className={s.sliderHead}>
        <label htmlFor={inputId} className={s.sliderLabel}>
          {label}
        </label>
        <span className={s.sliderValue} aria-hidden="true">
          {text}
        </span>
      </div>
      <div className={s.slider} style={style}>
        <span className={s.bubble} aria-hidden="true">
          {text}
        </span>
        <input
          id={inputId}
          type="range"
          className={s.range}
          name={name}
          min={min}
          max={max}
          step={step}
          value={v}
          disabled={disabled}
          aria-valuetext={text}
          onChange={(e) => {
            const n = Number(e.target.value);
            setInner(n);
            onChange?.(n);
          }}
        />
      </div>
      {scale !== false && (
        <div className={s.sliderScale} aria-hidden="true">
          <span>{scale ? scale[0] : format(min)}</span>
          <span>{scale ? scale[1] : format(max)}</span>
        </div>
      )}
    </div>
  );
}
