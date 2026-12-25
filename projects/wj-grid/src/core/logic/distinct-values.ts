import { type SortColumn, sortRows } from './sort-rows';

/** One value of a column among the rows (#273, D11). */
export interface DistinctValue {
  /** What a set of values holds (`valueKeyOf`); `null` for the blank value. */
  readonly key: string | null;
  /** The value as the first row with it shows it; `''` for the blank one. */
  readonly text: string;
  /** The number of rows with it; `null` when only a server knows (#283). */
  readonly count: number | null;
}

/** The values of a column in the rows, each once: in the column's sort order, the blank one last. */
export function distinctValues<T>(
  rows: readonly T[],
  keyOf: (row: T) => string | null,
  textOf: (row: T) => string,
  column: SortColumn<T>,
): readonly DistinctValue[] {
  const counts = new Map<string | null, number>();
  const firstRows: T[] = [];
  for (const row of rows) {
    const key = keyOf(row);
    const count = counts.get(key) ?? 0;
    counts.set(key, count + 1);
    if (count === 0 && key !== null) {
      firstRows.push(row);
    }
  }
  const values = sortRows(firstRows, [{ column, direction: 'asc' }]).map((row) => {
    const key = keyOf(row)!;
    // A format may leave a value without text: its key tells it from the others.
    return { key, text: textOf(row) || key, count: counts.get(key)! };
  });
  const blanks = counts.get(null);
  return blanks === undefined ? values : [...values, { key: null, text: '', count: blanks }];
}
