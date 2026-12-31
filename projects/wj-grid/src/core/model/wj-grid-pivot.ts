import type { WjGridAggregateName } from './wj-grid-aggregate';

/** What the cells of a pivot show of the rows that they are for (#888). */
export interface WjGridPivotValue {
  /** A column with an `aggregate`; any other has no effect. */
  readonly columnId: string;
  /** Which total; the `aggregate` of the column when it is not here. */
  readonly aggregate?: WjGridAggregateName;
}

/**
 * What people put in the columns and in the cells of a pivot (#888). What is in its rows is the
 * `groupBy` of the grid.
 */
export interface WjGridPivot {
  /**
   * The ids of the columns whose values become headers, the outermost first: `groupable` ones, and
   * not those of `groupBy`.
   */
  readonly columns: readonly string[];
  /** What the cells show; without any, how many rows there are. */
  readonly values: readonly WjGridPivotValue[];
}
