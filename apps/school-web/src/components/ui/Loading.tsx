import clsx from 'clsx';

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
