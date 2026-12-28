import type { WjGridFilterCondition, WjGridValueFilter } from './wj-grid-filter';

/**
 * A filter across columns: conditions, and groups of them. A row passes when it passes all of the
 * items (`'and'`), or any (`'or'`). Plain data, safe to store as JSON.
 *
 * Groups can be ten levels deep, the outermost one included; a group below them is dropped.
 *
 * @example People over 60, or who are on leave.
 * ```ts
 * const filter: WjGridCombinedFilter = {
 *   join: 'or',
 *   items: [
 *     { columnId: 'age', operator: 'greaterThan', value: 60 },
 *     { columnId: 'status', values: ['LEAVE'] },
 *   ],
 * };
 * ```
 */
export interface WjGridCombinedFilter {
  /** Whether a row must pass all of the items, or any. */
  readonly join: 'and' | 'or';
  /** What the group asks; one without items asks nothing. */
  readonly items: readonly WjGridCombinedFilterItem[];
}

/** A group, which has `items`, or a condition, which has a `columnId`. */
export type WjGridCombinedFilterItem = WjGridCombinedFilter | WjGridCombinedCondition;

/** A condition, or a set of values, on one column: the same as in the column's own filter. */
export type WjGridCombinedCondition = { readonly columnId: string } & (
  WjGridFilterCondition | WjGridValueFilter
);
