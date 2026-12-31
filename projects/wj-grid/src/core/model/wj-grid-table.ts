/** What {@link WjGridApi.getTable} puts in the table; by default the whole view. */
export interface WjGridTableOptions<T> {
  /**
   * The ids of the columns, in the order of the table, hidden ones too. By default those the user
   * did not hide, in the order of the screen, without those that have nothing to write. In a pivot
   * they are the ids of its own columns; with `rows`, those of the columns of the app.
   */
  readonly columnIds?: readonly string[];
  /**
   * `'selected'`: the selected rows that pass the filters. A list: these rows, as they are, such as
   * all those of a server. Both come without groups, totals or pinned rows, and in a pivot with the
   * columns of the app.
   */
  readonly rows?: 'selected' | readonly T[];
}

/**
 * What a grid shows, as plain data to write a file from (#290). Change it as you like before you
 * write it: rename a header, leave out a row. Rows that are one cell are not there, though the number
 * beside the label of a group counts them.
 */
export interface WjGridTable {
  /** The locale of the grid, for how a file writes numbers. */
  readonly locale: string;
  /** Whether the grid reads from right to left. */
  readonly isRtl: boolean;
  /**
   * Whether the rows are those of a pivot, all of kind `group` and `footer`. Such a table is written
   * whole, also to a CSV file.
   */
  readonly isPivoted?: boolean;
  /** The columns, in the order of the table. */
  readonly columns: readonly WjGridTableColumn[];
  /** The rows, from top to bottom. */
  readonly rows: readonly WjGridTableRow[];
}

/** A column of a {@link WjGridTable}. */
export interface WjGridTableColumn {
  /** The id of the column in the grid. */
  readonly id: string;
  /** The text of its header. */
  readonly header: string;
  /** In rem. */
  readonly width: number;
}

/** A row of a {@link WjGridTable}. */
export interface WjGridTableRow {
  /**
   * `row`: a row of the app. `context`: one of a tree that is shown only for those under it.
   * `group` and `footer`: the rows of the grid with labels and totals, so all those of a pivot.
   * `pinned`: a pinned row.
   */
  readonly kind: 'row' | 'context' | 'group' | 'footer' | 'pinned';
  /** How many groups or rows it is in; 0 at the top. */
  readonly level: number;
  /** `false` only for a group or a row that is closed, with others under it to open. */
  readonly isOpen: boolean;
  /** One for each column. */
  readonly cells: readonly WjGridTableCell[];
}

/** A cell of a {@link WjGridTableRow}. */
export interface WjGridTableCell {
  /** As the grid shows it, without a `cell` template. */
  readonly text: string;
  /**
   * What a spreadsheet gets in place of `text`: a number, or a day. A `number` column has it with a
   * `format` too: take it away to write the text, as for minutes shown as "1:30".
   */
  readonly value?: number | bigint | Date;
  /**
   * Its note, with the byline as the last line, when the grid has a `wj-grid-notes`. An Excel file
   * has it only with `wjGridXlsxNotes`.
   */
  readonly note?: string;
}
