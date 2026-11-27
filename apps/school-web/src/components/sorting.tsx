import clsx from 'clsx';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { firstDirection, type SortDirection, sortRows, type SortValue } from '../domain/sorting';
import { InfoTip } from './ui';

export interface SortState<Key extends string> { key: Key; direction: SortDirection }

/**
 * How to read a column for sorting. A plain function sorts numbers highest first and text A to Z on the first click;
 * use the object form for an ordered scale where the first click should follow the scale (e.g. pipeline stage, class level).
 */
export type SortColumn<Row> = ((row: Row) => SortValue) | { value: (row: Row) => SortValue; firstDirection: SortDirection };

/**
 * Click-to-sort for a table. Declare how to read each sortable column; render `sorted` and put
 * `<SortHeader {...header('column')}>` in the head. Columns not listed simply don't sort.
 *
 *   const { sorted, header } = useSort(rows, { name: (row) => row.name, score: (row) => row.score }, { key: 'name', direction: 'asc' });
 */
export function useSort<Row, Key extends string>(rows: readonly Row[], columns: Record<Key, SortColumn<Row>>, initial: SortState<NoInfer<Key>>) {
  const [sort, setSort] = useState<SortState<Key>>(initial);
    // Sorted on each render: tables here are school-sized, and columns may read from lookups that change.
  const column = columns[sort.key] as SortColumn<Row> | undefined;
  const read = typeof column === 'object' ? column.value : column;
  const sorted = read ? sortRows(rows, read, sort.direction) : [...rows];
  const header = (key: Key) => ({
    direction: sort.key === key ? sort.direction : null,
    onSort: () => setSort((previous) => {
      if (previous.key === key) return { key, direction: previous.direction === 'asc' ? 'desc' : 'asc' };
      const clicked: SortColumn<Row> = columns[key];
      return { key, direction: typeof clicked === 'object' ? clicked.firstDirection : firstDirection(rows, clicked) };
    }),
  });
  return { sorted, header, sort };
}

/** A sortable column heading. `hint` adds an info tip explaining the column. */
export function SortHeader({ children, direction, onSort, align = 'left', hint, className }: {
  children: ReactNode;
  direction: SortDirection | null;
  onSort: () => void;
  align?: 'left' | 'right';
  hint?: ReactNode;
  className?: string;
}) {
  const Icon = direction === 'asc' ? ArrowUp : direction === 'desc' ? ArrowDown : ChevronsUpDown;
  return (
    <th aria-sort={direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : 'none'} className={clsx(align === 'right' && 'text-right', className)}>
      <span className={clsx('inline-flex items-center gap-1', align === 'right' && 'flex-row-reverse')}>
        <button type="button" onClick={onSort} className={clsx('-mx-1 inline-flex items-center gap-1 rounded px-1 hover:text-ink', direction && 'text-ink', align === 'right' && 'flex-row-reverse')}>
          {children}
          <Icon className={clsx('size-3.5 shrink-0', !direction && 'opacity-40')} aria-hidden />
        </button>
        {hint && <InfoTip label={typeof children === 'string' ? `About ${children}` : 'About this column'}>{hint}</InfoTip>}
      </span>
    </th>
  );
}
