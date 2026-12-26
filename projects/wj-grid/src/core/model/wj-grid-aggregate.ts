/**
 * How the total of a column is made from the rows of a group (#285): blanks are left out of all,
 * and what is no number out of `sum` and `average`. A function gets the values that are not blank
 * and all the rows of the group.
 */
export type WjGridAggregate<T> =
  | 'sum'
  | 'count'
  | 'min'
  | 'max'
  | 'average'
  | ((values: readonly unknown[], rows: readonly T[]) => unknown);
