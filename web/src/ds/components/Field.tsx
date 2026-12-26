"use client";

import clsx from "clsx";
import {
  Children,
  createContext,
  Fragment,
  isValidElement,
  useContext,
  useId,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { Select as RadixSelect } from "radix-ui";
import { Icon, type IconName } from "../icons/Icon";
import { Loader } from "../brand/Brand";
import s from "./Field.module.css";

type Ctx = {
  id: string;
  describedBy?: string;
  invalid: boolean;
  valid: boolean;
  required?: boolean;
};
const FieldContext = createContext<Ctx | null>(null);

/**
 * Rótulo, controle e mensagem ligados: o controle de dentro recebe id, aria-describedby e aria-invalid.
 * error tem prioridade sobre success, que tem prioridade sobre hint.
 */
export function Field({
  label,
  hint,
  error,
  success,
  required,
  hideLabel,
  id,
  className,
  children,
}: {
  label: ReactNode;
  /** rótulo só para leitor de tela (o nome já aparece ao lado, numa linha de ajuste) */
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  success?: ReactNode;
  required?: boolean;
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  const auto = useId();
  const fieldId = id ?? auto;
  const msg = error || success || hint;
  const msgId = msg ? `${fieldId}-msg` : undefined;
  return (
    <FieldContext.Provider
      value={{
        id: fieldId,
        describedBy: msgId,
        invalid: !!error,
        valid: !error && !!success,
        required,
      }}
    >
      <div className={clsx(s.field, className)}>
        <label htmlFor={fieldId} className={hideLabel ? "sr-only" : s.label}>
          {label}
          {required && (
            <span className={s.required} aria-hidden="true">
              *
            </span>
          )}
        </label>
        {children}
        {msg && (
          <span
            id={msgId}
            className={clsx(s.message, error ? s.error : success && s.success)}
            role={error ? "alert" : undefined}
          >
            {error ? (
              <Icon name="erro" size={14} />
            ) : success ? (
              <Icon name="sucesso" size={14} />
            ) : null}
            {msg}
          </span>
        )}
      </div>
    </FieldContext.Provider>
  );
}

/** Liga um controle ao Field em volta (id, descrição, inválido). Uso interno do DS (DatePicker). */
export function useField(id?: string) {
  const ctx = useContext(FieldContext);
  return {
    id: id ?? ctx?.id,
    "aria-describedby": ctx?.describedBy,
    "aria-invalid": ctx?.invalid || undefined,
    required: ctx?.required,
    invalid: !!ctx?.invalid,
    valid: !!ctx?.valid,
  };
}

/** Classes do visual de campo. Uso interno do DS (DatePicker). */
export function controlClass(
  invalid: boolean,
  valid: boolean,
  disabled?: boolean,
  mono?: boolean,
  extra?: string,
) {
  return clsx(
    s.control,
    invalid && s.invalid,
    valid && s.valid,
    disabled && s.disabled,
    mono && s.mono,
    extra,
  );
}

function StatusIcon({ invalid, valid }: { invalid: boolean; valid: boolean }) {
  if (invalid) return <Icon name="erro" size={18} className={s.status} />;
  if (valid) return <Icon name="sucesso" size={18} className={s.status} />;
  return null;
}

type InputExtras = {
  /** ícone à esquerda (pesquisa, cadeado) */
  icon?: IconName;
  /** conteúdo à direita: botão de mostrar senha, unidade */
  end?: ReactNode;
  /** dados técnicos (placa, código, IP) em Google Sans Code */
  mono?: boolean;
  loading?: boolean;
  /** atalho de teclado mostrado no fim, como "/" */
  kbd?: string;
  controlClassName?: string;
  /** "underline": só a linha de baixo (exclusivo do login) */
  appearance?: "box" | "underline";
};

export function Input({
  icon,
  end,
  mono,
  loading,
  kbd,
  controlClassName,
  appearance = "box",
  className,
  id,
  disabled,
  ...rest
}: InputExtras & ComponentProps<"input">) {
  const f = useField(id);
  return (
    <div
      className={controlClass(
        f.invalid,
        f.valid,
        disabled,
        mono,
        clsx(appearance === "underline" && s.underline, controlClassName),
      )}
    >
      {icon && <Icon name={icon} size={18} />}
      <input
        id={f.id}
        aria-describedby={f["aria-describedby"]}
        aria-invalid={f["aria-invalid"]}
        required={f.required}
        disabled={disabled}
        className={clsx(s.input, className)}
        {...rest}
      />
      {loading && <Loader mono size={18} label={null} />}
      {!loading && <StatusIcon invalid={f.invalid} valid={f.valid} />}
      {end}
      {kbd && <kbd className={s.kbd}>{kbd}</kbd>}
    </div>
  );
}

/** Pesquisa: ícone de lupa e atalho opcional. */
export function SearchInput(
  props: Omit<InputExtras, "icon"> & ComponentProps<"input">,
) {
  return <Input icon="buscar" type="search" autoComplete="off" {...props} />;
}

/** Select nativo (lista do sistema, acessível e boa no celular) com a caixa do design system. */
/**
 * Seleção com o menu do design system (não o nativo do navegador). Mesma forma de usar de um <select>: filhos
 * <option> (e <optgroup>), value ou defaultValue, onChange(e) com e.target.value e name para formulários (um campo
 * oculto leva o valor). Teclado: setas, Enter, digitar a inicial e Esc, pelo Radix.
 */
export function Select({
  icon,
  mono,
  controlClassName,
  className,
  id,
  disabled,
  children,
  value,
  defaultValue,
  onChange,
  name,
  required,
  form,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
}: Omit<InputExtras, "end" | "loading" | "kbd" | "appearance"> &
  Pick<
    ComponentProps<"select">,
    | "className"
    | "id"
    | "disabled"
    | "children"
    | "name"
    | "required"
    | "form"
    | "aria-label"
    | "aria-labelledby"
  > & {
    value?: string;
    defaultValue?: string;
    onChange?: (e: { target: { value: string; name?: string } }) => void;
  }) {
  const f = useField(id);
  const options = selectOptions(children);
  const [inner, setInner] = useState(
    () => defaultValue ?? options[0]?.value ?? "",
  );
  const current = value ?? inner;
  const chosen = options.find((o) => o.value === current);
  return (
    <RadixSelect.Root
      value={enc(current)}
      onValueChange={(v) => {
        const val = dec(v);
        setInner(val);
        onChange?.({ target: { value: val, name } });
      }}
      disabled={disabled}
    >
      {name && <input type="hidden" name={name} value={current} form={form} />}
      <RadixSelect.Trigger
        id={f.id}
        aria-describedby={f["aria-describedby"]}
        aria-invalid={f["aria-invalid"]}
        aria-required={required ?? f.required}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledby}
        className={clsx(
          controlClass(f.invalid, f.valid, disabled, mono, controlClassName),
          s.selectTrigger,
          className,
        )}
      >
        {icon && <Icon name={icon} size={18} />}
        <span className={s.selectValue}>
          <RadixSelect.Value>{chosen?.label}</RadixSelect.Value>
        </span>
        <RadixSelect.Icon asChild>
          <Icon name="seta-baixo" size={18} className={s.chevron} />
        </RadixSelect.Icon>
      </RadixSelect.Trigger>
      <RadixSelect.Portal>
        <RadixSelect.Content
          position="popper"
          sideOffset={4}
          collisionPadding={8}
          className={s.selectMenu}
        >
          <RadixSelect.Viewport className={s.selectViewport}>
            {options.map((o) =>
              o.group ? (
                <RadixSelect.Label
                  key={`g-${o.group}`}
                  className={s.selectGroup}
                >
                  {o.group}
                </RadixSelect.Label>
              ) : (
                <RadixSelect.Item
                  key={o.value}
                  value={enc(o.value)}
                  disabled={o.disabled}
                  className={s.selectItem}
                >
                  <RadixSelect.ItemText>{o.label}</RadixSelect.ItemText>
                  <RadixSelect.ItemIndicator className={s.selectCheck}>
                    <Icon name="check" size={16} />
                  </RadixSelect.ItemIndicator>
                </RadixSelect.Item>
              ),
            )}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  );
}

/* o Radix não aceita valor vazio num item: "" vira um marcador e volta como "" */
const EMPTY = "\u0000vazio";
const enc = (v: string) => (v === "" ? EMPTY : v);
const dec = (v: string) => (v === EMPTY ? "" : v);

type SelectOption =
  | { value: string; label: ReactNode; disabled?: boolean; group?: undefined }
  | {
      group: ReactNode;
      value: string;
      label?: undefined;
      disabled?: undefined;
    };

/** As <option> (e os rótulos de <optgroup>) dos filhos, na ordem. */
function selectOptions(
  children: ReactNode,
  out: SelectOption[] = [],
): SelectOption[] {
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    const p = c.props as {
      value?: string | number;
      children?: ReactNode;
      disabled?: boolean;
      label?: ReactNode;
    };
    if (c.type === Fragment) selectOptions(p.children, out);
    else if (c.type === "optgroup") {
      out.push({ group: p.label, value: `g${out.length}` });
      selectOptions(p.children, out);
    } else if (c.type === "option") {
      const label = p.children;
      out.push({
        value: String(p.value ?? (typeof label === "string" ? label : "")),
        label,
        disabled: p.disabled,
      });
    }
  });
  return out;
}

export function Textarea({
  mono,
  controlClassName,
  className,
  id,
  disabled,
  ...rest
}: Pick<InputExtras, "mono" | "controlClassName"> &
  ComponentProps<"textarea">) {
  const f = useField(id);
  return (
    <div
      className={controlClass(
        f.invalid,
        f.valid,
        disabled,
        mono,
        clsx(s.textareaControl, controlClassName),
      )}
    >
      <textarea
        id={f.id}
        aria-describedby={f["aria-describedby"]}
        aria-invalid={f["aria-invalid"]}
        required={f.required}
        disabled={disabled}
        className={clsx(s.input, s.textarea, className)}
        {...rest}
      />
    </div>
  );
}
