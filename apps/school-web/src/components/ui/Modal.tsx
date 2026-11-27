import * as Dialog from '@radix-ui/react-dialog';
import clsx from 'clsx';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';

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
