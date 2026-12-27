/** A sort direction. */
export type WjGridSortDirection = 'asc' | 'desc';

/** One key of the sort: a column and its direction. */
export interface WjGridSortKey {
  /** The id of the column to sort by. */
  readonly columnId: string;
  /** Which way it sorts. */
  readonly direction: WjGridSortDirection;
}

/**
 * The keys that take effect: the first key of each column that is in the grid's columns and is
 * sortable, in order (Terms). The others stay in the model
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
 * The sort without the keys after the first `most` that take effect, for a server that sorts by no
 * more (#283). Keys of columns that are missing or not sortable are kept.
 */
export function limitSortKeys(
  sort: readonly WjGridSortKey[],
  most: number,
  isSortable: (columnId: string) => boolean,
): readonly WjGridSortKey[] {
  const effective = effectiveKeys(sort, isSortable);
  if (effective.length <= most) {
    return sort;
  }
  const kept = new Set(effective.slice(0, most));
  return sort.filter((key) => kept.has(key) || !isSortable(key.columnId));
}

/**
 * The sort after Enter or a click on a sortable header (`additive` for Shift):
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

/**
 * The sort after a choice in the sort control (#606, D5): `key` becomes the only effective key, or
 * none is left. Keys of columns that are missing or not sortable are kept, as in `applySortAction`.
 */
export function applySortChoice(
  sort: readonly WjGridSortKey[],
  key: WjGridSortKey | null,
  isSortable: (columnId: string) => boolean,
): WjGridSortKey[] {
  const kept = sort.filter((other) => !isSortable(other.columnId));
  return key === null ? kept : [key, ...kept];
}

/** A sort item of the header menu: set a direction, add the column, or remove it. */
export type WjGridSortCommand = 'asc' | 'desc' | 'add' | 'remove';

/**
 * The sort after a sort item of a column's header menu. "Key" means an effective key.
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
  const direction = command === 'asc' || command === 'desc' ? command : null;
  if (direction !== null && !isKey) {
    return [{ columnId, direction }, ...sort.filter((key) => !isSortable(key.columnId))];
  }
  // Keys of columns that are not sortable stay; a key that is not effective goes, and so does
  // this column's key on remove.
  const isDropped = (key: WjGridSortKey): boolean =>
    isSortable(key.columnId) &&
    (!effective.has(key) || (key.columnId === columnId && command === 'remove'));
  const next = sort
    .filter((key) => !isDropped(key))
    .map((key) =>
      direction !== null && key.columnId === columnId ? { columnId, direction } : key,
    );
  const isAppended = command === 'add' && !isKey;
  if (isAppended) {
    next.push({ columnId, direction: 'asc' });
  }
  return next;
}
