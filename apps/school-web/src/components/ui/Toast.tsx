import clsx from 'clsx';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { useSyncExternalStore } from 'react';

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
