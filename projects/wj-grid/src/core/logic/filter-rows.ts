import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import type { WjGridColumnType } from '../model/wj-grid-column-base';
import type {
  WjGridColumnFilter,
  WjGridConditionFilter,
  WjGridFilterCondition,
  WjGridFilters,
} from '../model/wj-grid-filter';
import { isBlank, isOrderedNumber } from './blank';
import { toDate } from './to-date';
import { dayOf, valueKeyOf } from './value-key';

/** Whether a row passes. */
export type RowTest<T> = (row: T) => boolean;

/** A column as the filters read it. */
export interface FilterColumn<T> {
  readonly column: WjGridColumnBase<T>;
  value(row: T): unknown;
  text(row: T): string;
  /** `textFold` of the grid's language. */
  fold(text: string): string;
}

/** Whether a condition can be applied: it may be unfinished, or not be for the column's type. */
export type ConditionFit = 'fits' | 'unfinished' | 'wrong';

/** What a `number` or `date` column is compared by: numbers, or days as `YYYY-MM-DD`. */
type Ordered = number | bigint | string;

/** A condition that compares the value with something. */
type ComparingCondition = Exclude<WjGridFilterCondition, { operator: 'blank' | 'notBlank' }>;

export const TEXT_OPERATORS: ReadonlySet<string> = new Set([
  'contains',
  'notContains',
  'startsWith',
  'endsWith',
  'equals',
  'notEquals',
]);

export const ORDER_OPERATORS: ReadonlySet<string> = new Set([
  'equals',
  'notEquals',
  'lessThan',
  'atMost',
  'greaterThan',
  'atLeast',
  'between',
]);

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The rows that pass every test, in their order. */
export function filterRows<T>(rows: readonly T[], tests: readonly RowTest<T>[]): readonly T[] {
  return tests.length === 0 ? rows : rows.filter((row) => tests.every((test) => test(row)));
}

/**
 * The part of a column's filter that takes effect: the conditions that fit, and the set as it is;
 * `null` for neither (#272, D3). A set without conditions always has the form of a filter by
 * values, so nobody meets an empty list of conditions (#884, D2).
 */
export function effectiveFilter(
  filter: WjGridColumnFilter,
  type: WjGridColumnType,
  fold: (text: string) => string,
): WjGridColumnFilter | null {
  if (filter.values) {
    return filter;
  }
  const conditions = filter.conditions.filter(
    (condition) => conditionFit(condition, type, fold) === 'fits',
  );
  if (conditions.length > 0) {
    return { ...filter, conditions };
  }
  return filter.andValues ? { values: filter.andValues } : null;
}

/** The keys a filter allows, alone or beside conditions; `undefined` when it has no set. */
export function allowedKeys(
  filter: WjGridColumnFilter | null,
): readonly (string | null)[] | undefined {
  return filter?.values ?? filter?.andValues;
}

/** Conditions alone, for a server that does not read a set beside them (#884, D4). */
export function withoutAndValues(filters: WjGridFilters): WjGridFilters {
  return Object.fromEntries(
    Object.entries(filters).map(([id, filter]) => [
      id,
      filter.andValues ? conditionsAlone(filter) : filter,
    ]),
  );
}

/** A filter by conditions without the set beside them. */
export function conditionsAlone({
  conditions,
  join,
}: WjGridConditionFilter): WjGridConditionFilter {
  return join ? { conditions, join } : { conditions };
}

/** The test of an {@link effectiveFilter}. */
export function filterTest<T>(filter: WjGridColumnFilter, target: FilterColumn<T>): RowTest<T> {
  if (filter.values) {
    return valuesTest(filter.values, target);
  }
  const passesConditions = conditionsTest(filter, target);
  if (!filter.andValues) {
    return passesConditions;
  }
  const hasAllowedKey = valuesTest(filter.andValues, target);
  return (row) => passesConditions(row) && hasAllowedKey(row);
}

/** Whether a condition fits a column's type (#272, D3). */
export function conditionFit(
  condition: WjGridFilterCondition,
  type: WjGridColumnType,
  fold: (text: string) => string,
): ConditionFit {
  if (!isComparing(condition)) {
    return 'fits';
  }
  if (type === 'text') {
    return TEXT_OPERATORS.has(condition.operator) ? textFit(condition.value, fold) : 'wrong';
  }
  if (type === 'boolean' || !ORDER_OPERATORS.has(condition.operator)) {
    return 'wrong';
  }
  const ends =
    condition.operator === 'between' ? [condition.value, condition.to] : [condition.value];
  const fits = ends.map((end) => orderedFit(end, type));
  return fits.find((fit) => fit === 'wrong') ?? fits.find((fit) => fit === 'unfinished') ?? 'fits';
}

function isComparing(condition: WjGridFilterCondition): condition is ComparingCondition {
  return condition.operator !== 'blank' && condition.operator !== 'notBlank';
}

function textFit(value: unknown, fold: (text: string) => string): ConditionFit {
  if (isBlank(value)) {
    return 'unfinished';
  }
  if (typeof value !== 'string') {
    return 'wrong';
  }
  return fold(value) === '' ? 'unfinished' : 'fits';
}

function orderedFit(value: unknown, type: 'number' | 'date'): ConditionFit {
  if (isBlank(value) || Number.isNaN(value)) {
    return 'unfinished';
  }
  const isRight = type === 'number' ? Number.isFinite(value) : isDay(value);
  return isRight ? 'fits' : 'wrong';
}

/** Exactly `YYYY-MM-DD`, of a day that exists. */
function isDay(value: unknown): boolean {
  return typeof value === 'string' && ISO_DAY.test(value) && toDate(value) !== undefined;
}

function valuesTest<T>(
  values: readonly (string | null)[],
  { column, value, text }: FilterColumn<T>,
): RowTest<T> {
  const keys = new Set(values);
  const keyOf = valueKeyOf(column, value, text);
  return (row) => keys.has(keyOf(row));
}

function conditionsTest<T>(filter: WjGridConditionFilter, target: FilterColumn<T>): RowTest<T> {
  const type = target.column.type ?? 'text';
  const tests = filter.conditions.map((condition) => conditionTest(condition, type, target));
  return filter.join === 'or'
    ? (row) => tests.some((test) => test(row))
    : (row) => tests.every((test) => test(row));
}

/** The test of a condition that fits its column. */
function conditionTest<T>(
  condition: WjGridFilterCondition,
  type: WjGridColumnType,
  target: FilterColumn<T>,
): RowTest<T> {
  if (isComparing(condition)) {
    return type === 'text' ? textTest(condition, target) : orderTest(condition, type, target);
  }
  const wantsBlank = condition.operator === 'blank';
  return (row) => isBlank(target.value(row)) === wantsBlank;
}

/** Compares folded texts; a blank value passes only the negative operators. */
function textTest<T>(
  { operator, value: asked }: ComparingCondition,
  { value, text, fold }: FilterColumn<T>,
): RowTest<T> {
  const matches = textMatcher(operator, fold(String(asked)));
  const isNegative = operator === 'notContains' || operator === 'notEquals';
  return (row) => (isBlank(value(row)) ? isNegative : matches(fold(text(row))));
}

function textMatcher(operator: string, asked: string): (text: string) => boolean {
  switch (operator) {
    case 'contains':
      return (text) => text.includes(asked);
    case 'notContains':
      return (text) => !text.includes(asked);
    case 'startsWith':
      return (text) => text.startsWith(asked);
    case 'endsWith':
      return (text) => text.endsWith(asked);
    case 'notEquals':
      return (text) => text !== asked;
    default:
      return (text) => text === asked;
  }
}

/** Compares numbers or local days; a value that is not one passes only `notEquals`. */
function orderTest<T>(
  condition: ComparingCondition,
  type: WjGridColumnType,
  { value }: FilterColumn<T>,
): RowTest<T> {
  const matches = orderMatcher(condition);
  const orderedOf = type === 'date' ? dayValue : numberValue;
  return (row) => {
    const ordered = orderedOf(value(row));
    return ordered === null ? condition.operator === 'notEquals' : matches(ordered);
  };
}

function numberValue(value: unknown): Ordered | null {
  return isOrderedNumber(value) ? value : null;
}

/** The day as a text; one that four digits cannot write would not order as a text. */
function dayValue(value: unknown): Ordered | null {
  const date = toDate(value);
  const day = date ? dayOf(date) : '';
  return ISO_DAY.test(day) ? day : null;
}

function orderMatcher(condition: ComparingCondition): (value: Ordered) => boolean {
  const asked = condition.value;
  switch (condition.operator) {
    case 'lessThan':
      return (value) => value < asked;
    case 'atMost':
      return (value) => value <= asked;
    case 'greaterThan':
      return (value) => value > asked;
    case 'atLeast':
      return (value) => value >= asked;
    case 'between':
      return betweenMatcher(asked, condition.to);
    case 'notEquals':
      return (value) => !isEqual(value, asked);
    default:
      return (value) => isEqual(value, asked);
  }
}

/** Both ends included, in either order. */
function betweenMatcher(from: Ordered, to: Ordered): (value: Ordered) => boolean {
  const [low, high] = from <= to ? [from, to] : [to, from];
  return (value) => value >= low && value <= high;
}

/** Not `===`: a bigint never is a number, though it may order as equal. */
function isEqual(a: Ordered, b: Ordered): boolean {
  return a <= b && a >= b;
}
