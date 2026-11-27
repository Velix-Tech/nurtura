import * as Popover from '@radix-ui/react-popover';
import clsx from 'clsx';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { type ChangeEvent, useState } from 'react';
import { DayPicker } from 'react-day-picker';
import { formatDate } from '../domain/dates';
import { Select } from './ui';

// ISO yyyy-mm-dd <-> local Date at midday (midday avoids any timezone edge flipping the day).
const toDate = (isoDate: string) => {
  const [year, month, day] = isoDate.split('-').map(Number) as [number, number, number];
  return new Date(year, month - 1, day, 12);
};
const toIso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/**
 * Calendar date picker used for every date choice in the app. `isDisabled` lets callers grey out
 * non-school days (weekends, holidays, mid-term breaks) on top of the min/max range.
 */
export function DatePicker({
  value,
  onChange,
  id,
  label,
  min,
  max,
  isDisabled,
  disabledHint,
  placeholder = 'Choose a date',
  className,
  monthYearPicker = false,
}: {
  value: string;
  onChange: (isoDate: string) => void;
  id?: string;
  /** Accessible name when there is no visible <label>. */
  label?: string;
  min?: string;
  max?: string;
  isDisabled?: (isoDate: string) => boolean;
  /** Short note under the calendar explaining greyed-out dates. */
  disabledHint?: string;
  placeholder?: string;
  className?: string;
  /** Month and year dropdowns, for dates far from today such as a date of birth. Needs `min` and `max`. */
  monthYearPicker?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = value ? toDate(value) : undefined;
  const disabled = [
    ...(min ? [{ before: toDate(min) }] : []),
    ...(max ? [{ after: toDate(max) }] : []),
    ...(isDisabled ? [(date: Date) => isDisabled(toIso(date))] : []),
  ];

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        id={id}
        aria-label={label ? `${label}: ${value ? formatDate(value, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'not set'}` : undefined}
        className={clsx(
          'group inline-flex min-h-10 w-full items-center justify-between gap-2 rounded-lg border border-line bg-white px-3 text-left text-[15px] text-ink shadow-xs transition-colors hover:border-brand-200 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100 data-[state=open]:border-brand-600',
          className,
        )}
      >
        <span className={clsx('truncate', !value && 'text-slate-400')}>
          {value ? formatDate(value, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : placeholder}
        </span>
        <CalendarDays className="size-4 shrink-0 text-muted group-hover:text-brand-700" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={6} collisionPadding={12} className="z-[60] rounded-xl border border-line bg-white p-3 shadow-lg ring-1 ring-black/5 focus:outline-none">
          <DayPicker
            mode="single"
            required
            selected={selected}
            defaultMonth={selected ?? (max ? toDate(max) : undefined)}
            startMonth={min ? toDate(min) : undefined}
            endMonth={max ? toDate(max) : undefined}
            onSelect={(date) => {
              if (!date) return;
              onChange(toIso(date));
              setOpen(false);
            }}
            disabled={disabled}
            weekStartsOn={1}
            showOutsideDays
            captionLayout={monthYearPicker ? 'dropdown' : 'label'}
            components={{
              Chevron: ({ orientation }) => (orientation === 'left' ? <ChevronLeft className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />),
              // Our styled select instead of the browser's native one.
              Dropdown: ({ options, value: dropdownValue, onChange: onDropdownChange, 'aria-label': ariaLabel }) => (
                <Select
                  size="sm"
                  label={ariaLabel}
                  value={String(dropdownValue)}
                  onValueChange={(nextValue) => onDropdownChange?.({ target: { value: nextValue } } as ChangeEvent<HTMLSelectElement>)}
                  options={(options ?? []).filter((option) => !option.disabled).map((option) => ({ value: String(option.value), label: option.label }))}
                  className="w-auto"
                />
              ),
            }}
            classNames={{
              root: 'relative text-sm',
              months: 'flex flex-col',
              month: 'space-y-2',
              month_caption: 'flex h-9 items-center px-1 font-semibold text-ink',
              caption_label: monthYearPicker ? 'sr-only' : 'text-sm',
              dropdowns: 'flex gap-1.5',
              nav: 'absolute top-0 right-0 flex gap-1',
              button_previous: 'inline-flex size-9 items-center justify-center rounded-lg text-muted hover:bg-canvas hover:text-ink disabled:opacity-30',
              button_next: 'inline-flex size-9 items-center justify-center rounded-lg text-muted hover:bg-canvas hover:text-ink disabled:opacity-30',
              month_grid: 'border-collapse',
              weekdays: 'flex',
              weekday: 'w-10 py-1 text-center text-xs font-medium text-muted',
              week: 'flex',
              day: 'p-0.5 text-center',
              day_button: 'inline-flex size-9 items-center justify-center rounded-lg tabular-nums hover:bg-brand-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 disabled:cursor-not-allowed disabled:hover:bg-transparent',
              today: 'font-bold text-brand-700',
              selected: '[&>button]:bg-brand-700 [&>button]:text-white [&>button]:hover:bg-brand-800',
              outside: 'text-slate-300',
              disabled: 'text-slate-300 line-through decoration-slate-200',
            }}
          />
          {disabledHint && <p className="mt-2 max-w-64 border-t border-line pt-2 text-xs text-muted">{disabledHint}</p>}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
