/** A new value the user wants in a cell. */
export interface WjGridCellChange<T> {
  /** The app's row object, as it is now. */
  readonly row: T;
  readonly columnId: string;
  /** The value, as the column's `field` or `value` gives it for a row. */
  readonly value: unknown;
}

/** What one action of the user changes (#276); the app applies it to its rows. */
export interface WjGridCellsChange<T> {
  /**
   * `fill`: values repeated over the rows below, with the handle or Ctrl+D; `paste`: from the
   * clipboard (#277); `edit`: typed in a cell (#279), one change.
   */
  readonly source: 'fill' | 'paste' | 'edit';
  /** At least one; cells the user may not change, or that have the value already, are left out. */
  readonly changes: readonly WjGridCellChange<T>[];
}
