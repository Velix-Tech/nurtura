import { getCapability, type CapabilityKey } from '@nurtura/capabilities';
import * as Dialog from '@radix-ui/react-dialog';
import * as Popover from '@radix-ui/react-popover';
import * as SelectPrimitive from '@radix-ui/react-select';
import clsx from 'clsx';
import { AlertTriangle, Check, CheckCircle2, ChevronDown, Info, Loader2, X } from 'lucide-react';
import { type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type Ref, type TextareaHTMLAttributes, useId, useState, useSyncExternalStore } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({ variant = 'primary', busy, className, children, disabled, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  return (
    <button
      {...rest}
      disabled={disabled || busy}
      className={clsx(
        'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        variant === 'primary' && 'bg-brand-700 text-white hover:bg-brand-800',
        variant === 'secondary' && 'border border-line bg-white text-ink hover:bg-canvas',
        variant === 'ghost' && 'text-brand-700 hover:bg-brand-50',
        variant === 'danger' && 'bg-bad text-white hover:bg-red-800',
        className,
      )}
    >
      {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  // min-w-0: inside a grid, a wide table scrolls within the card instead of stretching the page.
  return <section className={clsx('min-w-0 rounded-xl border border-line bg-white', className)}>{children}</section>;
}

export function CardHeader({ title, action, subtitle }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
      <div className="min-w-0">
        <h2 className="text-base font-semibold">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export type Tone = 'neutral' | 'ok' | 'warn' | 'bad' | 'info' | 'brand';
const TONES: Record<Tone, string> = {
  neutral: 'bg-slate-100 text-slate-700',
  ok: 'bg-green-50 text-ok',
  warn: 'bg-amber-50 text-warn',
  bad: 'bg-red-50 text-bad',
  info: 'bg-blue-50 text-info',
  brand: 'bg-brand-50 text-brand-700',
};

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={clsx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium', TONES[tone])}>{children}</span>;
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: Tone }) {
  return (
    <div className="rounded-xl border border-line bg-white p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className={clsx('mt-1 text-2xl font-semibold tabular-nums', tone === 'bad' && 'text-bad', tone === 'warn' && 'text-warn', tone === 'ok' && 'text-ok')}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

/** Grey placeholder block shaped like the content that is on its way. */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={clsx('block animate-pulse rounded-md bg-slate-200/80', className)} />;
}

/**
 * Page-level loading state: a skeleton of a header, a row of stats and a list, so the page keeps its shape
 * instead of flashing a spinner. `variant="inline"` is a compact skeleton for a card or panel.
 */
export function Loading({ label = 'Loading…', variant = 'page' }: { label?: string; variant?: 'page' | 'inline' }) {
  const rows = variant === 'page' ? 6 : 3;
  return (
    <div role="status" aria-live="polite" className={clsx(variant === 'page' ? 'space-y-6' : 'space-y-3 p-5')}>
      <span className="sr-only">{label}</span>
      {variant === 'page' && (
        <>
          <div className="space-y-2">
            <Skeleton className="h-7 w-56" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {[0, 1, 2].map((index) => <Skeleton key={index} className="h-24 rounded-xl" />)}
          </div>
        </>
      )}
      <div className={clsx(variant === 'page' && 'rounded-xl border border-line bg-white')}>
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className={clsx('flex items-center gap-3', variant === 'page' && 'border-t border-line px-5 py-4 first:border-t-0')}>
            <Skeleton className="size-9 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-2/5" />
              <Skeleton className="h-3 w-3/5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// Toasts: short confirmations that an action happened. A tiny module-level store, so any code
// (including mutation hooks outside React) can call `toast()`; <Toaster /> renders them.
type ToastItem = { id: number; message: string; tone: 'ok' | 'bad' };
let toasts: ToastItem[] = [];
let toastSeq = 0;
const toastListeners = new Set<() => void>();
const setToasts = (next: ToastItem[]) => {
  toasts = next;
  toastListeners.forEach((toastListener) => toastListener());
};
export function toast(message: string, tone: ToastItem['tone'] = 'ok'): void {
  const id = ++toastSeq;
  setToasts([...toasts, { id, message, tone }].slice(-3));
  setTimeout(() => setToasts(toasts.filter((existing) => existing.id !== id)), 4000);
}

export function Toaster() {
  const items = useSyncExternalStore(
    (listener) => (toastListeners.add(listener), () => toastListeners.delete(listener)),
    () => toasts,
  );
  // The live region stays mounted so screen readers announce each new toast.
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-[70] flex flex-col items-center gap-2 px-4 print:hidden">
      {items.map((item) => (
        <div key={item.id} className={clsx('pointer-events-auto flex max-w-md items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg', item.tone === 'ok' ? 'bg-ink' : 'bg-bad')}>
          {item.tone === 'ok' ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden /> : <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
          <span className="flex-1">{item.message}</span>
          <button onClick={() => setToasts(toasts.filter((existing) => existing.id !== item.id))} className="rounded p-0.5 opacity-70 hover:opacity-100" aria-label="Dismiss"><X className="size-4" /></button>
        </div>
      ))}
    </div>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-bad">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      {error instanceof Error ? error.message : 'Something went wrong. Please try again.'}
    </p>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-6 py-10 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-md text-sm text-muted">{children}</div>}
    </div>
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      {children(id)}
      {hint && !error && <p className="text-xs text-muted">{hint}</p>}
      {error && <p className="text-xs text-bad">{error}</p>}
    </div>
  );
}

const inputCls = 'block w-full rounded-lg border border-line bg-white px-3 py-2 text-[15px] placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100';
// React 19: `ref` is an ordinary prop, so it passes straight through the spread.
export const Input = (props: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) => <input {...props} className={clsx(inputCls, 'min-h-10', props.className)} />;
export const Textarea = (props: TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> }) => <textarea {...props} className={clsx(inputCls, props.className)} />;
export interface Option {
  value: string;
  label: string;
}

/** Styled, accessible dropdown (Radix Select). Values must be non-empty: use a sentinel such as 'all' for "any". */
export function Select({ value, onValueChange, options, id, label, placeholder, className, size = 'md', disabled }: {
  value: string;
  onValueChange: (value: string) => void;
  options: Option[];
  id?: string;
  /** Accessible name when there is no visible <label>. */
  label?: string;
  placeholder?: string;
  className?: string;
  size?: 'sm' | 'md';
  /** E.g. while the change it made is still saving. */
  disabled?: boolean;
}) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectPrimitive.Trigger
        id={id}
        aria-label={label}
        className={clsx(
          'group inline-flex w-full items-center justify-between gap-2 rounded-lg border border-line bg-white text-left text-ink shadow-xs transition-colors hover:border-brand-200 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:cursor-not-allowed disabled:opacity-60 data-[placeholder]:text-slate-400',
          size === 'sm' ? 'min-h-9 px-2.5 text-sm' : 'min-h-10 px-3 text-[15px]',
          className,
        )}
      >
        <span className="truncate"><SelectPrimitive.Value placeholder={placeholder} /></span>
        <SelectPrimitive.Icon>
          <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-data-[state=open]:rotate-180" aria-hidden />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          className="z-[60] max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-hidden rounded-xl border border-line bg-white shadow-lg ring-1 ring-black/5"
        >
          <SelectPrimitive.Viewport className="max-h-80 p-1">
            {options.map((option) => (
              <SelectPrimitive.Item
                key={option.value}
                value={option.value}
                className="relative flex min-h-9 cursor-pointer items-center rounded-lg py-2 pr-3 pl-8 text-sm text-ink outline-none select-none data-[highlighted]:bg-brand-50 data-[highlighted]:text-brand-800 data-[state=checked]:font-semibold"
              >
                <SelectPrimitive.ItemIndicator className="absolute left-2.5 inline-flex">
                  <Check className="size-4 text-brand-700" aria-hidden />
                </SelectPrimitive.ItemIndicator>
                <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

/** A Select with a visible caption above it, for filter bars. `className` sizes the wrapper (e.g. 'w-full sm:w-64'); `label` defaults to the caption. */
export function LabeledSelect({ caption, className, ...selectProps }: Parameters<typeof Select>[0] & { caption: string }) {
  return (
    <label className={className}>
      <span className="mb-1 block text-sm font-medium">{caption}</span>
      <Select label={caption} {...selectProps} />
    </label>
  );
}

/** Accessible modal (Radix Dialog): focus trap, Escape to close, and dropdowns layer correctly above it. */
/** `printable`: printing while it is open prints only the modal body (e.g. an ID card), not the page behind it. */
export function Modal({ open, onClose, title, children, footer, size = 'md', printable }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; size?: 'md' | 'lg' | 'xl'; printable?: boolean }) {
  return (
    <Dialog.Root open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40 print:hidden" />
        <Dialog.Content
          aria-describedby={undefined}
          data-print-modal={printable ? '' : undefined}
          className={clsx('fixed top-1/2 left-1/2 z-50 max-h-[calc(100vh-2rem)] -translate-x-1/2', size === 'md' ? 'w-[min(32rem,calc(100vw-2rem))]' : size === 'lg' ? 'w-[min(42rem,calc(100vw-2rem))]' : 'w-[min(56rem,calc(100vw-2rem))]', ' -translate-y-1/2 overflow-y-auto rounded-xl bg-white shadow-xl focus:outline-none')}
        >
          <div className="flex items-center justify-between border-b border-line px-5 py-4 print:hidden">
            <Dialog.Title className="font-semibold">{title}</Dialog.Title>
            <Dialog.Close className="rounded p-1 text-muted hover:bg-canvas" aria-label="Close">
              <X className="size-5" />
            </Dialog.Close>
          </div>
          <div className="space-y-4 px-5 py-4">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3 print:hidden">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }) {
  const initials = name.split(' ').map((namePart) => namePart[0]).slice(0, 2).join('');
  return (
    <span aria-hidden className={clsx('inline-flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-800', size === 'sm' ? 'size-8 text-xs' : 'size-10 text-sm')}>
      {initials}
    </span>
  );
}

/** Planned-capability badge driven by the shared registry (PRD §10.3). */
export function PlannedBadge({ capability }: { capability: CapabilityKey }) {
  return <Badge tone="neutral">Planned · {getCapability(capability).milestone}</Badge>;
}

/**
 * A small (i) that explains a term new to the user, e.g. a column heading such as "Prompts".
 * Opens on hover with a mouse, and on tap or keyboard everywhere (a plain tooltip never opens on a phone).
 */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const hover = (next: boolean) => (event: { pointerType: string }) => { if (event.pointerType === 'mouse') setOpen(next); };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={label}
        onPointerEnter={hover(true)}
        onPointerLeave={hover(false)}
        className="inline-flex size-5 shrink-0 items-center justify-center rounded-full align-middle text-muted hover:text-brand-700"
      >
        <Info className="size-3.5" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="top"
          sideOffset={6}
          collisionPadding={12}
          onOpenAutoFocus={(event) => event.preventDefault()}
          className="z-[60] max-w-xs rounded-lg bg-ink px-3 py-2 text-left text-xs font-normal leading-relaxed text-white shadow-lg"
        >
          {children}
          <Popover.Arrow className="fill-ink" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm [&_td]:px-5 [&_td]:py-3 [&_th]:px-5 [&_th]:py-2.5 [&_th]:font-medium [&_th]:text-muted [&_tbody_tr]:border-t [&_tbody_tr]:border-line">
        {children}
      </table>
    </div>
  );
}
