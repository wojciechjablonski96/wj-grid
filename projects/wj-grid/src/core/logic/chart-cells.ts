/* What a chart of cells reads of a grid (#891). A port gives it, and may not be imported here. */

/** The cells of a chart, by what stays the same when the grid changes. */
export interface ChartCells {
  /**
   * The keys of rows of the app and of groups, in the order of the grid. A footer has the key of its
   * group. Without what has no values of its own: gaps, and rows drawn whole.
   */
  readonly rowKeys: readonly unknown[];
  readonly columnIds: readonly string[];
}

export interface ChartColumn {
  readonly id: string;
  /** As drawn: the headers of the groups around it, the outermost first, and its own. */
  readonly names: readonly string[];
  readonly isRowHeader: boolean;
  /** Not hidden, by the user, by the width or by a closed group. Only the plan asks. */
  readonly isShown: boolean;
  /** The columns that this one is the total of, in a pivot, other totals too; empty for others. */
  readonly parts: ReadonlySet<string>;
}

export interface ChartRow {
  readonly key: unknown;
  /** The keys of the groups around it, the outermost first. */
  readonly groupKeys: readonly unknown[];
  /** Of a group: the values of the groups around it and its own; `null` for a row of the app. */
  readonly names: readonly string[] | null;
  cell(columnId: string): ChartCell;
  /** Apart from the value: to write a number takes longer than to read it, and few are shown. */
  text(columnId: string): string;
}

export interface ChartCell {
  /** `null` when it is covered, wrong, or a group has no total there. */
  readonly value: unknown;
  /** The value is missing because of a formula that is wrong (#887). */
  readonly isWrong: boolean;
}

/** The grid as it is now. */
export interface ChartSource {
  /** All that the grid has, hidden ones too. */
  readonly columns: readonly ChartColumn[];
  /** Those of the rows that the grid has, in the order of the keys. Reads no value. */
  rowsOf(keys: readonly unknown[]): readonly ChartRow[];
}
