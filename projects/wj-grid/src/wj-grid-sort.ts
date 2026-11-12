/** A sort direction. */
export type WjGridSortDirection = 'asc' | 'desc';

/** One key of the sort: a column and its direction. */
export interface WjGridSortKey {
  columnId: string;
  direction: WjGridSortDirection;
}

/**
 * The keys that take effect: the first key of each column that is in the grid's columns and is
 * sortable, in order (docs/designs/wj-grid-260-sorting.md, Terms). The others stay in the model
 * but are ignored.
 */
export function effectiveKeys(
  sort: readonly WjGridSortKey[],
  isSortable: (columnId: string) => boolean,
): WjGridSortKey[] {
  const seen = new Set<string>();
  const keys: WjGridSortKey[] = [];
  for (const key of sort) {
    if (!seen.has(key.columnId) && isSortable(key.columnId)) {
      seen.add(key.columnId);
      keys.push(key);
    }
  }
  return keys;
}

/**
 * The sort after Enter or a click on a sortable header (`additive` for Shift), from the state
 * table of the design (§ 4):
 *
 * - plain: a column already sorted reverses and becomes the only key; another column becomes
 *   the only key, ascending;
 * - additive: a new column is appended ascending; ascending becomes descending in place;
 *   descending is removed.
 *
 * Keys of columns that are missing or not sortable are kept, after the effective ones, so a
 * saved sort survives a column that comes back; repeated keys of sortable columns are dropped.
 */
export function applySortAction(
  sort: readonly WjGridSortKey[],
  columnId: string,
  additive: boolean,
  isSortable: (columnId: string) => boolean,
): WjGridSortKey[] {
  const effective = effectiveKeys(sort, isSortable);
  const kept = sort.filter((key) => !isSortable(key.columnId));
  const current = effective.find((key) => key.columnId === columnId);
  let next: WjGridSortKey[];
  if (!additive) {
    next = [{ columnId, direction: current?.direction === 'asc' ? 'desc' : 'asc' }];
  } else if (!current) {
    next = [...effective, { columnId, direction: 'asc' }];
  } else if (current.direction === 'asc') {
    next = effective.map((key) => (key === current ? { columnId, direction: 'desc' } : key));
  } else {
    next = effective.filter((key) => key !== current);
  }
  return [...next, ...kept];
}
