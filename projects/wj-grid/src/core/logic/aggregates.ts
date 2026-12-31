import type { WjGridAggregate } from '../model/wj-grid-aggregate';
import { isBlank, isOrderedNumber } from './blank';
import { type SortColumn, isEmptyKey } from './sort-rows';

/** What {@link totalOf} reads of a column. */
export interface AggregatedColumn<T> {
  readonly aggregate: WjGridAggregate<T>;
  value(row: T): unknown;
  /** Whether the value is missing because of a formula that is wrong (#887). */
  isWrong(row: T): boolean;
  /** How the column sorts, for `min` and `max`. */
  readonly order: SortColumn<T>;
}

/** The total of a column; `value` is `null` when there is nothing to count. */
export interface Total<T> {
  readonly value: unknown;
  /** The row that has the value, of `min` and `max`. */
  readonly row?: T;
  /** Whether the value is missing because of a formula that is wrong (#891, D7). */
  readonly isWrong?: boolean;
}

const NOTHING = { value: null };
const WRONG = { value: null, isWrong: true };

/** The total of the column in these rows (#285, D4). */
export function totalOf<T>(column: AggregatedColumn<T>, rows: readonly T[]): Total<T> {
  const { aggregate } = column;
  // Without one of its values a total looks right and is not (#887, D13).
  if (rows.some((row) => column.isWrong(row))) {
    return WRONG;
  }
  if (aggregate === 'min' || aggregate === 'max') {
    return extremeOf(column, rows, aggregate === 'min' ? -1 : 1);
  }
  const values = rows.map((row) => column.value(row)).filter((value) => !isBlank(value));
  if (typeof aggregate === 'function') {
    const value = aggregate(values, rows);
    return isBlank(value) ? NOTHING : { value };
  }
  if (aggregate === 'count') {
    return { value: values.length };
  }
  const numbers = values.filter(isOrderedNumber);
  if (numbers.length === 0) {
    return NOTHING;
  }
  const sum = sumOf(numbers);
  return { value: aggregate === 'sum' ? sum : Number(sum) / numbers.length };
}

/** Big integers stay exact unless a plain number is among them. */
export function sumOf(numbers: readonly (number | bigint)[]): number | bigint {
  return numbers.every((value) => typeof value === 'bigint')
    ? numbers.reduce((sum, value) => sum + value, 0n)
    : numbers.reduce<number>((sum, value) => sum + Number(value), 0);
}

/** The first row with the smallest (`sign` −1) or largest value. */
function extremeOf<T>(
  { order, value }: AggregatedColumn<T>,
  rows: readonly T[],
  sign: 1 | -1,
): Total<T> {
  let best: { readonly key: unknown; readonly row: T } | null = null;
  for (const row of rows) {
    const key = order.keyOf(row);
    const isBetter =
      !isEmptyKey(key) && (best === null || sign * order.compare(key, best.key, row, best.row) > 0);
    if (isBetter) {
      best = { key, row };
    }
  }
  return best === null ? NOTHING : { value: value(best.row), row: best.row };
}
