import * as Popover from '@radix-ui/react-popover';
import { Info } from 'lucide-react';
import { type ReactNode, useState } from 'react';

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
