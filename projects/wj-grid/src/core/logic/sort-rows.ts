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
 * How a column sorts ("What a column sorts by" and "Empty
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
    return customKeyOf(column.compare, value);
  }
  const type: WjGridColumnType = column.type ?? 'text';
  switch (type) {
    case 'number':
      return numberKeyOf(value);
    case 'date':
      return dateKeyOf(value);
    case 'boolean':
      return booleanKeyOf(value);
    default:
      return textKeyOf(value, text, compareText);
  }
}

/** A column with its own `compare`: the value, empty when blank. */
function customKeyOf<T>(
  compare: NonNullable<WjGridColumn<T>['compare']>,
  value: (row: T) => unknown,
): SortColumn<T> {
  return {
    keyOf: (row) => {
      const v = value(row);
      return isBlank(v) ? EMPTY : v;
    },
    compare: (a, b, rowA, rowB) => compare(a, b, rowA, rowB),
  };
}

/** A number or bigint; anything else, `NaN` included, is empty. */
function numberKeyOf<T>(value: (row: T) => unknown): SortColumn<T> {
  return {
    keyOf: (row) => {
      const v = value(row);
      return typeof v === 'bigint' || (typeof v === 'number' && !Number.isNaN(v)) ? v : EMPTY;
    },
    compare: compareOrdered,
  };
}

/** The time of a value `toDate` reads; anything else is empty. */
function dateKeyOf<T>(value: (row: T) => unknown): SortColumn<T> {
  return {
    keyOf: (row) => toDate(value(row))?.getTime() ?? EMPTY,
    compare: compareOrdered,
  };
}

/** A boolean, false first; anything else is empty. */
function booleanKeyOf<T>(value: (row: T) => unknown): SortColumn<T> {
  return {
    keyOf: (row) => {
      const v = value(row);
      return typeof v === 'boolean' ? v : EMPTY;
    },
    compare: (a, b) => Number(a) - Number(b),
  };
}

/** The text shown, compared with `compareText`; empty when the value is blank. */
function textKeyOf<T>(
  value: (row: T) => unknown,
  text: (row: T) => string,
  compareText: (a: string, b: string) => number,
): SortColumn<T> {
  return {
    keyOf: (row) => (isBlank(value(row)) ? EMPTY : text(row)),
    compare: (a, b) => compareText(a as string, b as string),
  };
}

/**
 * The rows ordered by the keys, primary first. Each key's values are computed once per row;
 * empty values come last in both directions; rows equal on every key keep their input order.
 */
export function sortRows<T>(rows: readonly T[], specs: readonly SortSpec<T>[]): T[] {
  const keys = specs.map((spec) => rows.map((row) => spec.column.keyOf(row)));
  const signs = specs.map((spec) => (spec.direction === 'desc' ? -1 : 1));
  const order = rows.map((_, index) => index);
  const compareByKey = (k: number, i: number, j: number): number => {
    const a = keys[k][i];
    const b = keys[k][j];
    if (a === EMPTY || b === EMPTY) {
      return compareEmpty(a, b);
    }
    return signs[k] * Math.sign(specs[k].column.compare(a, b, rows[i], rows[j]));
  };
  order.sort((i, j) => {
    for (let k = 0; k < specs.length; k++) {
      const result = compareByKey(k, i, j);
      if (result !== 0) {
        return result;
      }
    }
    return i - j;
  });
  return order.map((index) => rows[index]);
}

/** Two keys, one of them or both empty: an empty key comes last, whatever the direction. */
function compareEmpty(a: unknown, b: unknown): number {
  if (a === b) {
    return 0;
  }
  return a === EMPTY ? 1 : -1;
}
