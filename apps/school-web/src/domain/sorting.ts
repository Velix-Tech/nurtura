// Table sorting, shared by every sortable table.

export type SortDirection = 'asc' | 'desc';
export type SortValue = string | number | null | undefined;

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Sorted copy of `rows`. Missing values always go last, whichever the direction; text sorts naturally ("Nursery 2" before "Nursery 10"); ties keep their order. */
export function sortRows<Row>(rows: readonly Row[], value: (row: Row) => SortValue, direction: SortDirection): Row[] {
  const sign = direction === 'asc' ? 1 : -1;
  return rows
    .map((row, index) => ({ row, index, key: value(row) }))
    .sort((first, second) => {
      const firstMissing = first.key === null || first.key === undefined || first.key === '';
      const secondMissing = second.key === null || second.key === undefined || second.key === '';
      if (firstMissing || secondMissing) return firstMissing === secondMissing ? first.index - second.index : firstMissing ? 1 : -1;
      const order = typeof first.key === 'number' && typeof second.key === 'number' ? first.key - second.key : collator.compare(String(first.key), String(second.key));
      return order * sign || first.index - second.index;
    })
    .map((entry) => entry.row);
}

/** The direction a column sorts in when first clicked: numbers highest first, text A to Z. */
export function firstDirection<Row>(rows: readonly Row[], value: (row: Row) => SortValue): SortDirection {
  const sample = rows.map(value).find((key) => key !== null && key !== undefined && key !== '');
  return typeof sample === 'number' ? 'desc' : 'asc';
}
