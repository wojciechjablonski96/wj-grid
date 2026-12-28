/** A total that the grid makes by itself, or asks a server for (#785). */
export type WjGridAggregateName = 'sum' | 'count' | 'min' | 'max' | 'average';

/**
 * How the total of a column is made from the rows of a group (#285): blanks are left out of all,
 * and what is no number out of `sum` and `average`. A function gets the values that are not blank
 * and all the rows of the group.
 */
export type WjGridAggregate<T> =
  WjGridAggregateName | ((values: readonly unknown[], rows: readonly T[]) => unknown);
