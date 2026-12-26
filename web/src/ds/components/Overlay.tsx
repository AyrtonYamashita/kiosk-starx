"use client";

import clsx from "clsx";
import Link from "next/link";
import {
  Dialog,
  DropdownMenu,
  Popover as RadixPopover,
  Tooltip as RadixTooltip,
} from "radix-ui";
import {
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Icon, type IconName } from "../icons/Icon";
import { Button } from "./Button";
import { Checkbox } from "./Controls";
import s from "./Overlay.module.css";

/* ───────── Menu ───────── */

/** Menu de ações. trigger: o botão que abre (asChild). */
export function Menu({
  trigger,
  align = "end",
  children,
  label,
}: {
  trigger: ReactNode;
  align?: "start" | "center" | "end";
  children: ReactNode;
  label?: string;
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          sideOffset={6}
          collisionPadding={12}
          className={clsx(s.floating, s.menu)}
          aria-label={label}
        >
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

type ItemProps = {
  icon?: IconName;
  danger?: boolean;
  end?: ReactNode;
  children: ReactNode;
};

export function MenuItem({
  icon,
  danger,
  end,
  children,
  className,
  ...rest
}: ItemProps & Omit<ComponentProps<typeof DropdownMenu.Item>, "children">) {
  return (
    <DropdownMenu.Item
      className={clsx(s.item, danger && s.itemDanger, className)}
      {...rest}
    >
      {icon && <Icon name={icon} size={16} />}
      <span className={s.itemLabel}>{children}</span>
      {end}
    </DropdownMenu.Item>
  );
}

/** Item de menu que navega. */
export function MenuLink({
  icon,
  href,
  children,
}: {
  icon?: IconName;
  href: string;
  children: ReactNode;
}) {
  return (
    <DropdownMenu.Item asChild className={s.item}>
      <Link href={href}>
        {icon && <Icon name={icon} size={16} />}
        <span className={s.itemLabel}>{children}</span>
      </Link>
    </DropdownMenu.Item>
  );
}

/** Opção de escolha única dentro do menu (dropdown de filtro): marcada ganha fundo de marca e check. */
export function MenuRadioGroup({
  value,
  onValueChange,
  options,
}: {
  value: string;
  onValueChange: (v: string) => void;
  options: { value: string; label: ReactNode }[];
}) {
  return (
    <DropdownMenu.RadioGroup value={value} onValueChange={onValueChange}>
      {options.map((o) => (
        <DropdownMenu.RadioItem
          key={o.value}
          value={o.value}
          className={s.item}
        >
          <span className={s.spacer} aria-hidden="true" />
          <span className={s.itemLabel}>{o.label}</span>
          <DropdownMenu.ItemIndicator>
            <Icon name="check" size={16} />
          </DropdownMenu.ItemIndicator>
        </DropdownMenu.RadioItem>
      ))}
    </DropdownMenu.RadioGroup>
  );
}

export function MenuSeparator() {
  return <DropdownMenu.Separator className={s.separator} />;
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return (
    <DropdownMenu.Label className={s.menuLabel}>{children}</DropdownMenu.Label>
  );
}

/* ───────── Popover e tooltip ───────── */

export function Popover({
  trigger,
  title,
  children,
  align = "center",
  open,
  onOpenChange,
}: {
  trigger: ReactNode;
  title?: ReactNode;
  children: ReactNode;
  align?: "start" | "center" | "end";
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <RadixPopover.Root open={open} onOpenChange={onOpenChange}>
      <RadixPopover.Trigger asChild>{trigger}</RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content
          align={align}
          sideOffset={6}
          collisionPadding={12}
          className={clsx(s.floating, s.popover)}
        >
          {title && <div className={s.popoverTitle}>{title}</div>}
          <div className={s.popoverText}>{children}</div>
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}

/** Coloque um TooltipProvider no topo do app (uma vez). */
export const TooltipProvider = ({ children }: { children: ReactNode }) => (
  <RadixTooltip.Provider delayDuration={400} skipDelayDuration={200}>
    {children}
  </RadixTooltip.Provider>
);

/** Dica curta no hover e no foco. Não ponha informação essencial só aqui. */
export function Tooltip({
  content,
  side = "top",
  children,
}: {
  content: ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  children: ReactNode;
}) {
  return (
    <RadixTooltip.Root>
      <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
      <RadixTooltip.Portal>
        <RadixTooltip.Content
          side={side}
          sideOffset={6}
          collisionPadding={8}
          className={s.tooltip}
        >
          {content}
        </RadixTooltip.Content>
      </RadixTooltip.Portal>
    </RadixTooltip.Root>
  );
}

/* ───────── Modal ───────── */

type Tone = "danger" | "warning" | "info" | "primary" | "success";
const TONE_ICON: Record<Tone, IconName> = {
  danger: "alerta",
  warning: "alerta",
  info: "info",
  primary: "info",
  success: "sucesso",
};

type ModalProps = {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** botão que abre (opcional; sem ele, controle por open) */
  trigger?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** ícone de tom ao lado do título (confirmações) */
  tone?: Tone;
  icon?: IconName;
  size?: "sm" | "md" | "lg";
  footer?: ReactNode;
  children?: ReactNode;
  /** impede fechar clicando fora (formulário com dados) */
  modalLock?: boolean;
};

function CloseButton() {
  return (
    <Dialog.Close className={s.close} aria-label="Fechar" title="Fechar">
      <Icon name="fechar" size={18} />
    </Dialog.Close>
  );
}

/** Modal centralizado (caixa dentro de caixa). No mobile vira folha inferior. */
export function Modal({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  tone,
  icon,
  size = "md",
  footer,
  children,
  modalLock,
}: ModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className={s.scrim} />
        <Dialog.Content
          className={clsx(s.modal, size !== "md" && s[size])}
          onPointerDownOutside={
            modalLock ? (e) => e.preventDefault() : undefined
          }
          {...(description ? {} : { "aria-describedby": undefined })}
        >
          <div className={s.inner}>
            <div className={s.header}>
              {tone && (
                <span
                  className={clsx(s.toneIcon, s[`tone-${tone}`])}
                  aria-hidden="true"
                >
                  <Icon name={icon ?? TONE_ICON[tone]} size={20} />
                </span>
              )}
              <div className={s.headerText}>
                <Dialog.Title className={s.title}>{title}</Dialog.Title>
                {description && (
                  <Dialog.Description className={s.description}>
                    {description}
                  </Dialog.Description>
                )}
              </div>
              <CloseButton />
            </div>
            {children && <div className={s.body}>{children}</div>}
            {footer && <div className={s.footer}>{footer}</div>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/**
 * Confirmação de ação. danger: botão destrutivo. check: caixa que precisa ser marcada antes de confirmar
 * (ações irreversíveis em muitos aparelhos). onConfirm pode ser assíncrono; o botão mostra carregando.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  tone = "danger",
  confirmLabel,
  cancelLabel = "Cancelar",
  check,
  onConfirm,
  children,
}: Omit<ModalProps, "footer" | "size" | "icon" | "modalLock"> & {
  confirmLabel: string;
  cancelLabel?: string;
  check?: string;
  onConfirm: () => unknown | Promise<unknown>;
}) {
  const [inner, setInner] = useState(false);
  const isOpen = open ?? inner;
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const setOpen = (v: boolean) => {
    if (busy) return;
    if (!v) setChecked(false);
    setInner(v);
    onOpenChange?.(v);
  };
  return (
    <Modal
      open={isOpen}
      onOpenChange={setOpen}
      trigger={trigger}
      title={title}
      description={description}
      tone={tone}
      size="sm"
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => setOpen(false)}
            disabled={busy}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            loading={busy}
            disabled={!!check && !checked}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
                setBusy(false);
                setChecked(false);
                setInner(false);
                onOpenChange?.(false);
              } catch {
                setBusy(false);
              }
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
      {check && (
        <Checkbox
          label={check}
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
        />
      )}
    </Modal>
  );
}

/* ───────── Painel lateral ───────── */

/** Painel lateral direito (edição, filtros). No mobile vira folha inferior. */
export function Drawer({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  footer,
  width,
  children,
  modalLock,
}: Omit<ModalProps, "tone" | "icon" | "size"> & { width?: number }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className={clsx(s.scrim, s.drawerScrim)} />
        <Dialog.Content
          className={s.drawer}
          style={
            width
              ? ({ "--drawer-w": `${width}px` } as CSSProperties)
              : undefined
          }
          onPointerDownOutside={
            modalLock ? (e) => e.preventDefault() : undefined
          }
          {...(description ? {} : { "aria-describedby": undefined })}
        >
          <div className={s.drawerHead}>
            <Dialog.Title className={s.drawerTitle}>{title}</Dialog.Title>
            <CloseButton />
          </div>
          {description && (
            <Dialog.Description className="sr-only">
              {description}
            </Dialog.Description>
          )}
          <div className={s.drawerBody}>{children}</div>
          {footer && <div className={s.drawerFoot}>{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/* ───────── Folha inferior ───────── */

/** Folha inferior (mobile): ações rápidas, filtros, menus. */
export function BottomSheet({
  open,
  onOpenChange,
  trigger,
  title,
  children,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className={s.scrim} />
        <Dialog.Content className={s.sheet} aria-describedby={undefined}>
          <span className={s.handle} aria-hidden="true" />
          <Dialog.Title className={s.sheetTitle}>{title}</Dialog.Title>
          <div className={s.sheetBody}>{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Item de folha inferior (44 px). href navega e fecha; onClick executa e fecha. */
export function SheetItem({
  icon,
  href,
  onClick,
  danger,
  tile,
  children,
}: {
  icon?: IconName;
  href?: string;
  onClick?: () => void;
  danger?: boolean;
  /** ação de navegação (folha de ações rápidas): 56 px, ícone em bloco e seta */
  tile?: boolean;
  children: ReactNode;
}) {
  const body = tile ? (
    <>
      {icon && (
        <span className={s.sheetTile}>
          <Icon name={icon} size={22} />
        </span>
      )}
      <span className={s.itemLabel}>{children}</span>
      {href && (
        <Icon name="seta-direita" size={18} className={s.sheetChevron} />
      )}
    </>
  ) : (
    <>
      {icon && <Icon name={icon} size={18} />}
      <span className={s.itemLabel}>{children}</span>
    </>
  );
  return (
    <Dialog.Close asChild>
      {href ? (
        <Link
          href={href}
          className={clsx(
            s.sheetItem,
            tile && s.sheetItemTile,
            danger && s.itemDanger,
          )}
        >
          {body}
        </Link>
      ) : (
        <button
          type="button"
          className={clsx(
            s.sheetItem,
            tile && s.sheetItemTile,
            danger && s.itemDanger,
          )}
          onClick={onClick}
        >
          {body}
        </button>
      )}
    </Dialog.Close>
  );
}
