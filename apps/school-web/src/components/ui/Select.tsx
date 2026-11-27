import * as SelectPrimitive from '@radix-ui/react-select';
import clsx from 'clsx';
import { Check, ChevronDown } from 'lucide-react';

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
