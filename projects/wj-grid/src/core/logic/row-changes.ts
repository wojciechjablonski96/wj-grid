/** The changes {@link wjGridChangeRows} makes. */
export interface WjGridRowChanges<T> {
  /** The key of a row, as the grid's `rowId`. */
  readonly rowId: (row: T) => string | number;
  /**
   * Rows to write: one whose key is there takes its place, the others are added at `at`. Of rows
   * with one key the last counts.
   */
  readonly put?: readonly T[];
  /** The keys of the rows to take out; it wins over `put`. */
  readonly remove?: readonly (string | number)[] | ReadonlySet<string | number>;
  /** Where rows are added: `'end'` (the default), `'start'` or an index in the rows given, kept inside them. */
  readonly at?: 'start' | 'end' | number;
}

/**
 * A new array with rows added, updated and removed, for the signal the grid's `rows` reads (#282).
 * The other rows stay the same objects, so the grid keeps what the user sees and sorts only what
 * changed. Returns `rows` itself when nothing changes.
 */
export function wjGridChangeRows<T>(
  rows: readonly T[],
  changes: WjGridRowChanges<T>,
): readonly T[] {
  const { rowId } = changes;
  const removed = new Set(changes.remove);
  const toAdd = new Map((changes.put ?? []).map((row) => [rowId(row), row]));
  removed.forEach((key) => toAdd.delete(key));

  const at = placeOf(changes.at ?? 'end', rows.length);
  const before: T[] = [];
  const after: T[] = [];
  let isChanged = false;
  const replaced = new Set<string | number>();
  rows.forEach((row, index) => {
    const key = rowId(row);
    if (removed.has(key)) {
      isChanged = true;
      return;
    }
    const next = toAdd.has(key) ? toAdd.get(key)! : row;
    isChanged ||= next !== row;
    replaced.add(key);
    (index < at ? before : after).push(next);
  });
  replaced.forEach((key) => toAdd.delete(key));
  return isChanged || toAdd.size > 0 ? [...before, ...toAdd.values(), ...after] : rows;
}

function placeOf(at: 'start' | 'end' | number, length: number): number {
  if (at === 'start') {
    return 0;
  }
  return at === 'end' || Number.isNaN(at) ? length : Math.min(Math.max(at, 0), length);
}
