/** What a condition on a `text` column asks of the text shown. */
export type WjGridTextOperator =
  'contains' | 'notContains' | 'startsWith' | 'endsWith' | 'equals' | 'notEquals';

/** How a condition on a `number` or `date` column compares the value. */
export type WjGridOrderOperator =
  'equals' | 'notEquals' | 'lessThan' | 'atMost' | 'greaterThan' | 'atLeast';

/**
 * One condition of a filter. A `number` column compares with a number, a `date` column with a day
 * as `YYYY-MM-DD`, in local time. `between` includes both ends, in either order. A blank value
 * matches only `blank`, `notEquals` and `notContains`.
 */
export type WjGridFilterCondition =
  | { readonly operator: WjGridTextOperator; readonly value: string }
  | { readonly operator: WjGridOrderOperator; readonly value: number | string }
  | {
      readonly operator: 'between';
      readonly value: number | string;
      readonly to: number | string;
    }
  | { readonly operator: 'blank' | 'notBlank' };

/** What a condition asks: every operator of every type. */
export type WjGridFilterOperator = WjGridFilterCondition['operator'];

/** A filter by conditions, and by a set of values too when it has `andValues`. */
export interface WjGridConditionFilter {
  /** A condition that does not fit the column's type, or is not finished, is ignored. */
  readonly conditions: readonly WjGridFilterCondition[];
  /** How the conditions combine. Defaults to `'and'`. */
  readonly join?: 'and' | 'or';
  /**
   * The keys a row may have besides, as `values` of a {@link WjGridValueFilter}: it must pass the
   * conditions and have one of them, whatever `join` is. With `wjGridRemoteRows` it has effect only
   * when `conditionsWithValues` is set.
   */
  readonly andValues?: readonly (string | null)[];
  /** Not here: the values beside conditions are `andValues`. */
  readonly values?: never;
}

/** A filter by a set of values. */
export interface WjGridValueFilter {
  /**
   * The keys a row may have (see `valueKey` of the column); `null` is a blank value. An empty list
   * matches no row.
   */
  readonly values: readonly (string | null)[];
  /** Not here: a filter with conditions has its values in `andValues`. */
  readonly conditions?: never;
  /** Not here: it goes with `conditions`. */
  readonly andValues?: never;
}

/** What one column asks of a row: conditions, a set of values, or both. */
export type WjGridColumnFilter = WjGridConditionFilter | WjGridValueFilter;

/** The filters of a grid by column id; a row is shown when it passes all of them. */
export type WjGridFilters = Readonly<Record<string, WjGridColumnFilter>>;
