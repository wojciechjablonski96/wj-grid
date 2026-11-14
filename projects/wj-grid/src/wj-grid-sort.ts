/** A sort direction. */
export type WjGridSortDirection = 'asc' | 'desc';

/** One key of the sort: a column and its direction. */
export interface WjGridSortKey {
  readonly columnId: string;
  readonly direction: WjGridSortDirection;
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

/** A sort item of the header menu (#265): set a direction, add the column, or remove it. */
export type WjGridSortCommand = 'asc' | 'desc' | 'add' | 'remove';

/**
 * The sort after a sort item of a column's header menu, from the table of
 * docs/designs/wj-grid-265-header-menu.md (§ 6). "Key" means an effective key.
 *
 * - `asc` / `desc`: on a key, sets its direction and keeps its position; on another column, makes
 *   it the only effective key;
 * - `add`: appends a column that is not a key, ascending;
 * - `remove`: removes a key; the others keep their order.
 *
 * Keys of columns that are missing or not sortable stay where they are; repeated keys of sortable
 * columns are dropped, as in `applySortAction`. A column that is not sortable changes nothing.
 */
export function applySortCommand(
  sort: readonly WjGridSortKey[],
  columnId: string,
  command: WjGridSortCommand,
  isSortable: (columnId: string) => boolean,
): WjGridSortKey[] {
  if (!isSortable(columnId)) {
    return [...sort];
  }
  const effective = new Set(effectiveKeys(sort, isSortable));
  const isKey = sort.some((key) => effective.has(key) && key.columnId === columnId);
  if ((command === 'asc' || command === 'desc') && !isKey) {
    return [{ columnId, direction: command }, ...sort.filter((key) => !isSortable(key.columnId))];
  }
  const next: WjGridSortKey[] = [];
  for (const key of sort) {
    if (!isSortable(key.columnId)) {
      next.push(key);
    } else if (!effective.has(key) || (key.columnId === columnId && command === 'remove')) {
      continue;
    } else if (key.columnId === columnId && (command === 'asc' || command === 'desc')) {
      next.push({ columnId, direction: command });
    } else {
      next.push(key);
    }
  }
  if (command === 'add' && !isKey) {
    next.push({ columnId, direction: 'asc' });
  }
  return next;
}
