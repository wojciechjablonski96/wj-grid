import { isBlank, isOrderedNumber } from './blank';
import { toDate } from './to-date';
import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { WjGridColumnType } from '../model/wj-grid-column-base';
import { WjGridSortDirection } from '../model/wj-grid-sort';
import { TextKey, TextOrder } from './text-order';

/** Marks an empty value: it sorts last in both directions. */
const EMPTY = Symbol('empty');

/** Whether a key is of an empty value, which no comparison gets. */
export function isEmptyKey(key: unknown): boolean {
  return key === EMPTY;
}

/** How one column sorts: the value of a row to compare (or `EMPTY`), and how to compare two. */
export interface SortColumn<T> {
  keyOf(row: T): unknown;
  /** Two non-empty keys, ascending order. */
  compare(a: unknown, b: unknown, rowA: T, rowB: T): number;
  /**
   * Optional: the keys of all the rows turned into keys that compare faster, in the same order,
   * with their comparison. Empty keys stay empty.
   */
  rekey?(keys: readonly unknown[]): ColumnKeys<T>;
  /** The app's own comparison, which may read more than the keys: rows never keep their order. */
  readonly isCustom?: boolean;
}

/** The keys of all the rows for one column, and how to compare two non-empty ones. */
interface ColumnKeys<T> {
  readonly keys: readonly unknown[];
  compare(a: unknown, b: unknown, rowA: T, rowB: T): number;
}

/** A key of the sort with the column it sorts by. */
export interface SortSpec<T> {
  readonly column: SortColumn<T>;
  readonly direction: WjGridSortDirection;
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
 * text (`text(row)`) in the `textOrder`; the other types compare their value. A column's own
 * `compare` receives the values and never an empty one.
 */
export function sortColumn<T>(
  column: WjGridColumnBase<T>,
  value: (row: T) => unknown,
  text: (row: T) => string,
  textOrder: TextOrder,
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
      return textKeyOf(value, text, textOrder);
  }
}

/** A column with its own `compare`: the value, empty when blank. */
function customKeyOf<T>(
  compare: NonNullable<WjGridColumnBase<T>['compare']>,
  value: (row: T) => unknown,
): SortColumn<T> {
  return {
    keyOf: (row) => {
      const v = value(row);
      return isBlank(v) ? EMPTY : v;
    },
    compare: (a, b, rowA, rowB) => compare(a, b, rowA, rowB),
    isCustom: true,
  };
}

/** A number or bigint; anything else, `NaN` included, is empty. */
function numberKeyOf<T>(value: (row: T) => unknown): SortColumn<T> {
  return {
    keyOf: (row) => {
      const v = value(row);
      return isOrderedNumber(v) ? v : EMPTY;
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

/**
 * The text shown, in the `textOrder`; empty when the value is blank. A whole sort compares the
 * texts' keys (`TextOrder.keysOf`), faster than comparing the texts.
 */
function textKeyOf<T>(
  value: (row: T) => unknown,
  text: (row: T) => string,
  textOrder: TextOrder,
): SortColumn<T> {
  return {
    keyOf: (row) => (isBlank(value(row)) ? EMPTY : text(row)),
    compare: (a, b) => textOrder.compare(a as string, b as string),
    rekey: (keys) => {
      const texts = keys.filter((key) => key !== EMPTY) as string[];
      const textKeys = textOrder.keysOf(texts);
      let next = 0;
      return {
        keys: keys.map((key) => (key === EMPTY ? EMPTY : textKeys.keys[next++])),
        compare: (a, b) => textKeys.compare(a as TextKey, b as TextKey),
      };
    },
  };
}

/** Rows with the keys they sort by: one list for each key of the sort. */
export interface KeyedRows<T> {
  readonly rows: readonly T[];
  readonly specs: readonly SortSpec<T>[];
  readonly keys: readonly (readonly unknown[])[];
}

/** Compares two rows by their index. */
export type CompareIndexes = (i: number, j: number) => number;

/** Reads the keys of every row, once each. */
export function keyedRows<T>(rows: readonly T[], specs: readonly SortSpec<T>[]): KeyedRows<T> {
  const keys = specs.map(({ column }) => rows.map((row) => column.keyOf(row)));
  return { rows, specs, keys };
}

/** The rows ordered by the keys, as `sortedOrder` says. */
export function sortRows<T>(rows: readonly T[], specs: readonly SortSpec<T>[]): T[] {
  return sortedOrder(keyedRows(rows, specs)).map((index) => rows[index]);
}

/**
 * The indexes of the rows ordered by the keys, primary first; empty values come last in both
 * directions; rows equal on every key keep their input order.
 */
export function sortedOrder<T>({ rows, specs, keys }: KeyedRows<T>): number[] {
  const columns = specs.map(({ column }, k) =>
    column.rekey ? column.rekey(keys[k]) : { keys: keys[k], compare: column.compare },
  );
  return rows.map((_, index) => index).sort(compareRows(rows, specs, columns));
}

/** The order of `sortedOrder` for a few comparisons, without making faster keys first. */
export function compareKeyed<T>({ rows, specs, keys }: KeyedRows<T>): CompareIndexes {
  const columns = specs.map(({ column }, k) => ({
    keys: keys[k],
    compare: (a: unknown, b: unknown, rowA: T, rowB: T) => column.compare(a, b, rowA, rowB),
  }));
  return compareRows(rows, specs, columns);
}

function compareRows<T>(
  rows: readonly T[],
  specs: readonly SortSpec<T>[],
  columns: readonly ColumnKeys<T>[],
): CompareIndexes {
  const signs = specs.map((spec) => (spec.direction === 'desc' ? -1 : 1));
  const compareByKey = (k: number, i: number, j: number): number => {
    const a = columns[k].keys[i];
    const b = columns[k].keys[j];
    if (a === EMPTY || b === EMPTY) {
      return compareEmpty(a, b);
    }
    return signs[k] * Math.sign(columns[k].compare(a, b, rows[i], rows[j]));
  };
  return (i, j) => {
    for (let k = 0; k < specs.length; k++) {
      const result = compareByKey(k, i, j);
      if (result !== 0) {
        return result;
      }
    }
    return i - j;
  };
}

/** Two keys, one of them or both empty: an empty key comes last, whatever the direction. */
function compareEmpty(a: unknown, b: unknown): number {
  if (a === b) {
    return 0;
  }
  return a === EMPTY ? 1 : -1;
}
