"use client";

import clsx from "clsx";
import { Popover as RadixPopover } from "radix-ui";
import { useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "../icons/Icon";
import { Select, controlClass, useField } from "./Field";
import f from "./Field.module.css";
import s from "./DatePicker.module.css";

/* Datas como texto "AAAA-MM-DD" no fuso do navegador (o mesmo formato do <input type="date">). */
type Ymd = string;
const pad = (n: number) => String(n).padStart(2, "0");
const toYmd = (d: Date): Ymd => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromYmd = (v: Ymd) => {
  const [y, m, d] = v.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const valid = (v: string | undefined | null): v is Ymd => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(fromYmd(v).getTime());
const addDays = (v: Ymd, n: number) => {
  const d = fromYmd(v);
  d.setDate(d.getDate() + n);
  return toYmd(d);
};
const addMonths = (v: Ymd, n: number) => {
  const d = fromYmd(v);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  // 31/01 + 1 mês = 28 ou 29/02, não 03/03
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toYmd(d);
};
const monthStart = (v: Ymd) => `${v.slice(0, 7)}-01`;

const WEEK = [
  ["D", "domingo"],
  ["S", "segunda-feira"],
  ["T", "terça-feira"],
  ["Q", "quarta-feira"],
  ["Q", "quinta-feira"],
  ["S", "sexta-feira"],
  ["S", "sábado"],
] as const;

const shortDate = (v: Ymd) => fromYmd(v).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
const longDate = (v: Ymd) => fromYmd(v).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const monthTitle = (v: Ymd) => {
  const t = fromYmd(v).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/**
 * Data com calendário do DS (no lugar do seletor nativo do navegador). Valor "AAAA-MM-DD" ou "" (sem data).
 * Teclado no calendário: setas mudam o dia, Page Up/Down o mês, Home/End o início e o fim da semana, Enter escolhe.
 * clearLabel: botão que deixa sem data (ex.: "Sem validade").
 */
export function DatePicker({
  value,
  onChange,
  min,
  max,
  name,
  id,
  disabled,
  placeholder = "Escolha a data",
  clearLabel,
  "aria-label": ariaLabel,
  className,
}: {
  value: Ymd | "";
  onChange: (v: Ymd | "") => void;
  min?: Ymd;
  max?: Ymd;
  name?: string;
  id?: string;
  disabled?: boolean;
  placeholder?: string;
  clearLabel?: string;
  "aria-label"?: string;
  className?: string;
}) {
  const fld = useField(id);
  const [open, setOpen] = useState(false);
  const [today] = useState(() => toYmd(new Date()));
  const selected = valid(value) ? value : null;
  const start = () => {
    let v = selected ?? today;
    if (min && v < min) v = min;
    if (max && v > max) v = max;
    return v;
  };
  const [focus, setFocus] = useState<Ymd>(start);
  const grid = useRef<HTMLDivElement>(null);
  const out = (v: Ymd) => (!!min && v < min) || (!!max && v > max);

  const view = monthStart(focus);
  // 6 semanas a partir do domingo antes do dia 1
  const first = fromYmd(view);
  const gridStart = addDays(view, -first.getDay());
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const prevDisabled = !!min && addDays(view, -1) < min;
  const nextDisabled = !!max && addMonths(view, 1) > max;

  const move = (v: Ymd) => {
    if (min && v < min) v = min;
    if (max && v > max) v = max;
    setFocus(v);
    // foco no novo dia depois de renderizar
    requestAnimationFrame(() => grid.current?.querySelector<HTMLButtonElement>(`[data-day="${v}"]`)?.focus());
  };
  const pick = (v: Ymd) => {
    if (out(v)) return;
    onChange(v);
    setOpen(false);
  };
  const onKey = (e: KeyboardEvent) => {
    const keys: Record<string, () => Ymd> = {
      ArrowLeft: () => addDays(focus, -1),
      ArrowRight: () => addDays(focus, 1),
      ArrowUp: () => addDays(focus, -7),
      ArrowDown: () => addDays(focus, 7),
      PageUp: () => addMonths(focus, e.shiftKey ? -12 : -1),
      PageDown: () => addMonths(focus, e.shiftKey ? 12 : 1),
      Home: () => addDays(focus, -fromYmd(focus).getDay()),
      End: () => addDays(focus, 6 - fromYmd(focus).getDay()),
    };
    if (keys[e.key]) {
      e.preventDefault();
      move(keys[e.key]());
    }
  };

  return (
    <RadixPopover.Root
      open={open}
      onOpenChange={(o) => {
        if (o) setFocus(start());
        setOpen(o);
      }}
    >
      {name && <input type="hidden" name={name} value={selected ?? ""} />}
      <RadixPopover.Trigger asChild disabled={disabled}>
        <button
          type="button"
          id={fld.id}
          aria-describedby={fld["aria-describedby"]}
          aria-haspopup="dialog"
          aria-label={ariaLabel ? `${ariaLabel}: ${selected ? shortDate(selected) : placeholder}` : undefined}
          disabled={disabled}
          className={clsx(controlClass(fld.invalid, fld.valid, disabled), f.selectTrigger, s.trigger, className)}
        >
          <Icon name="calendario" size={18} />
          <span className={clsx(f.selectValue, !selected && s.placeholder)}>{selected ? shortDate(selected) : placeholder}</span>
        </button>
      </RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content
          align="start"
          sideOffset={4}
          collisionPadding={8}
          className={s.panel}
          aria-label="Calendário"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            grid.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus();
          }}
        >
          <div className={s.head}>
            <button type="button" className={s.nav} onClick={() => move(addMonths(focus, -1))} disabled={prevDisabled} aria-label="Mês anterior">
              <Icon name="seta-esquerda" size={18} />
            </button>
            <span className={s.month} aria-live="polite">
              {monthTitle(view)}
            </span>
            <button type="button" className={s.nav} onClick={() => move(addMonths(focus, 1))} disabled={nextDisabled} aria-label="Próximo mês">
              <Icon name="seta-direita" size={18} />
            </button>
          </div>
          <div ref={grid} role="grid" aria-label={monthTitle(view)} className={s.grid} onKeyDown={onKey}>
            <div role="row" className={s.week}>
              {WEEK.map(([d, full]) => (
                <span key={full} role="columnheader" className={s.weekday}>
                  <abbr title={full}>{d}</abbr>
                </span>
              ))}
            </div>
            {Array.from({ length: 6 }, (_, w) => (
              <div role="row" key={w} className={s.week}>
                {days.slice(w * 7, w * 7 + 7).map((d) => {
                  const other = d.slice(0, 7) !== view.slice(0, 7);
                  return (
                    <span role="gridcell" key={d} aria-selected={d === selected || undefined}>
                      <button
                        type="button"
                        data-day={d}
                        className={s.day}
                        data-other={other ? "" : undefined}
                        data-today={d === today ? "" : undefined}
                        data-selected={d === selected ? "" : undefined}
                        tabIndex={d === focus ? 0 : -1}
                        disabled={out(d)}
                        aria-label={longDate(d)}
                        aria-current={d === today ? "date" : undefined}
                        onClick={() => pick(d)}
                        onFocus={() => d !== focus && setFocus(d)}
                      >
                        {Number(d.slice(8))}
                      </button>
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
          <div className={s.foot}>
            {clearLabel ? (
              <button
                type="button"
                className={s.footBtn}
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
              >
                {clearLabel}
              </button>
            ) : (
              <span />
            )}
            <button type="button" className={s.footBtn} disabled={out(today)} onClick={() => pick(today)}>
              Hoje
            </button>
          </div>
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}

/**
 * Hora numa lista do DS (no lugar do seletor nativo), de step em step minutos. Valor "HH:MM". Um valor fora da grade
 * (ex.: 08:10 com step 15) entra na lista para não se perder.
 */
export function TimeSelect({
  value,
  defaultValue,
  onChange,
  step = 15,
  name,
  id,
  disabled,
  "aria-label": ariaLabel,
}: {
  value?: string;
  defaultValue?: string;
  onChange?: (v: string) => void;
  step?: number;
  name?: string;
  id?: string;
  disabled?: boolean;
  "aria-label"?: string;
}) {
  const times = Array.from({ length: Math.ceil(1440 / step) }, (_, i) => `${pad(Math.floor((i * step) / 60))}:${pad((i * step) % 60)}`);
  const extra = [value, defaultValue].filter((t): t is string => !!t && /^\d{2}:\d{2}$/.test(t) && !times.includes(t));
  const all = [...times, ...extra].sort();
  return (
    <Select
      icon="relogio"
      id={id}
      name={name}
      value={value}
      defaultValue={defaultValue}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(e) => onChange?.(e.target.value)}
      mono
    >
      {all.map((t) => (
        <option key={t} value={t}>
          {t}
        </option>
      ))}
    </Select>
  );
}
