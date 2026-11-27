import { useIsFetching, useIsMutating } from '@tanstack/react-query';
import clsx from 'clsx';

/**
 * One loading signal for the whole app: a thin bar across the top while the user waits on the server.
 * It counts every action in flight and every read that has nothing to show yet (a new page, class or filter).
 * Refreshes behind data already on screen (polling, pushed updates) stay quiet. Any query or mutation can opt
 * out with `meta: { background: true }`. Pages still show their own skeletons and button spinners.
 */
export function ActivityBar() {
  const reads = useIsFetching({ predicate: (query) => query.state.data === undefined && !query.meta?.background });
  const actions = useIsMutating({ predicate: (mutation) => !mutation.options.meta?.background });
  const busy = reads + actions > 0;
  return (
    <div
      role="progressbar"
      aria-label="Loading"
      aria-hidden={!busy}
      className={clsx(
        'pointer-events-none fixed inset-x-0 top-0 z-[70] h-0.5 overflow-hidden transition-opacity print:hidden',
        // A short delay so answers that arrive almost at once don't flash the bar.
        busy ? 'opacity-100 delay-150' : 'opacity-0',
      )}
    >
      <div className="h-full w-1/3 animate-activity bg-brand-600" />
    </div>
  );
}
