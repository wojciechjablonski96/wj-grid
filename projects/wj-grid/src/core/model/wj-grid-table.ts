/** What {@link WjGridApi.getTable} puts in the table; by default the whole view. */
export interface WjGridTableOptions<T> {
  /**
   * The ids of the columns, in the order of the table, hidden ones too. By default those the user
   * did not hide, in the order of the screen, without those that have nothing to write.
   */
  readonly columns?: readonly string[];
  /**
   * `'selected'`: the selected rows that pass the filters. A list: these rows, as they are, such as
   * all those of a server. Both come without groups, totals or pinned rows.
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
  readonly isRtl: boolean;
  readonly columns: readonly WjGridTableColumn[];
  readonly rows: readonly WjGridTableRow[];
}

export interface WjGridTableColumn {
  readonly id: string;
  readonly header: string;
  /** In rem. */
  readonly width: number;
}

export interface WjGridTableRow {
  /**
   * `row`: a row of the app. `context`: one of a tree that is shown only for those under it.
   * `group` and `footer`: the rows of the grid with labels and totals. `pinned`: a pinned row.
   */
  readonly kind: 'row' | 'context' | 'group' | 'footer' | 'pinned';
  /** How many groups or rows it is in; 0 at the top. */
  readonly level: number;
  /** `false` only for a group or a row that is closed, with others under it. */
  readonly isOpen: boolean;
  /** One for each column. */
  readonly cells: readonly WjGridTableCell[];
}

export interface WjGridTableCell {
  /** As the grid shows it, without a `cell` template. */
  readonly text: string;
  /**
   * What a spreadsheet gets in place of `text`: a number, or a day. A `number` column has it with a
   * `format` too: take it away to write the text, as for minutes shown as "1:30".
   */
  readonly value?: number | bigint | Date;
}
