/** The cells the user marked (#276): a rectangle of the page, as shown. */
export interface WjGridCellRange<T> {
  /** The app's row objects, in the order shown; at least one. */
  readonly rows: readonly T[];
  /** The ids of the columns, in the order shown; a column of checkboxes is not among them. */
  readonly columnIds: readonly string[];
}
