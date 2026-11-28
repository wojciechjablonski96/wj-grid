import { toDate } from './to-date';
import { WjGridColumn, WjGridColumnType } from '../model/wj-grid-column';
import { WjGridSortDirection } from '../model/wj-grid-sort';

/** Marks an empty value: it sorts last in both directions. */
const EMPTY = Symbol('empty');

/** How one column sorts: the value of a row to compare (or `EMPTY`), and how to compare two. */
export interface SortColumn<T> {
  keyOf(row: T): unknown;
  /** Two non-empty keys, ascending order. */
  compare(a: unknown, b: unknown, rowA: T, rowB: T): number;
}

/** A key of the sort with the column it sorts by. */
export interface SortSpec<T> {
  readonly column: SortColumn<T>;
  readonly direction: WjGridSortDirection;
}

function isBlank(value: unknown): boolean {
  return value === null || value === undefined || value === '';
}

function compareOrdered(a: unknown, b: unknown): number {
  // No subtraction: number and bigint may mix.
  if ((a as number) < (b as number)) {
    return -1;
  }
  return (a as number) > (b as number) ? 1 : 0;
}

/**
 * How a column sorts (docs/designs/wj-grid-260-sorting.md, "What a column sorts by" and "Empty
 * values"). Emptiness is judged on the value, before any format. A `text` column compares its
 * text (`text(row)`) with `compareText`; the other types compare their value. A column's own
 * `compare` receives the values and never an empty one.
 */
export function sortColumn<T>(
  column: WjGridColumn<T>,
  value: (row: T) => unknown,
  text: (row: T) => string,
  compareText: (a: string, b: string) => number,
): SortColumn<T> {
  if (column.compare) {
    const compare = column.compare;
    return {
      keyOf: (row) => {
        const v = value(row);
        return isBlank(v) ? EMPTY : v;
      },
      compare: (a, b, rowA, rowB) => compare(a, b, rowA, rowB),
    };
  }
  const type: WjGridColumnType = column.type ?? 'text';
  switch (type) {
    case 'number':
      return {
        keyOf: (row) => {
          const v = value(row);
          return typeof v === 'bigint' || (typeof v === 'number' && !Number.isNaN(v)) ? v : EMPTY;
        },
        compare: compareOrdered,
      };
    case 'date':
      return {
        keyOf: (row) => toDate(value(row))?.getTime() ?? EMPTY,
        compare: compareOrdered,
      };
    case 'boolean':
      return {
        keyOf: (row) => {
          const v = value(row);
          return typeof v === 'boolean' ? v : EMPTY;
        },
        compare: (a, b) => Number(a) - Number(b),
      };
    default:
      return {
        keyOf: (row) => (isBlank(value(row)) ? EMPTY : text(row)),
        compare: (a, b) => compareText(a as string, b as string),
      };
  }
}

/**
 * The rows ordered by the keys, primary first. Each key's values are computed once per row;
 * empty values come last in both directions; rows equal on every key keep their input order.
 */
export function sortRows<T>(rows: readonly T[], specs: readonly SortSpec<T>[]): T[] {
  const keys = specs.map((spec) => rows.map((row) => spec.column.keyOf(row)));
  const signs = specs.map((spec) => (spec.direction === 'desc' ? -1 : 1));
  const order = rows.map((_, index) => index);
  order.sort((i, j) => {
    for (let k = 0; k < specs.length; k++) {
      const a = keys[k][i];
      const b = keys[k][j];
      if (a === EMPTY || b === EMPTY) {
        if (a !== b) {
          return a === EMPTY ? 1 : -1;
        }
        continue;
      }
      const result = specs[k].column.compare(a, b, rows[i], rows[j]);
      if (result !== 0) {
        return signs[k] * Math.sign(result);
      }
    }
    return i - j;
  });
  return order.map((index) => rows[index]);
}
