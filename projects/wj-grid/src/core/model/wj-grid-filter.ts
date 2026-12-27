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

/** A filter by conditions. */
export interface WjGridConditionFilter {
  /** A condition that does not fit the column's type, or is not finished, is ignored. */
  readonly conditions: readonly WjGridFilterCondition[];
  /** How the conditions combine. Defaults to `'and'`. */
  readonly join?: 'and' | 'or';
  /** Not here: a filter has conditions or values, never both. */
  readonly values?: never;
}

/** A filter by a set of values. */
export interface WjGridValueFilter {
  /**
   * The keys a row may have (see `valueKey` of the column); `null` is a blank value. An empty list
   * matches no row.
   */
  readonly values: readonly (string | null)[];
  /** Not here: a filter has conditions or values, never both. */
  readonly conditions?: never;
}

/** What one column asks of a row: conditions, or a set of values. */
export type WjGridColumnFilter = WjGridConditionFilter | WjGridValueFilter;

/** The filters of a grid by column id; a row is shown when it passes all of them. */
export type WjGridFilters = Readonly<Record<string, WjGridColumnFilter>>;
