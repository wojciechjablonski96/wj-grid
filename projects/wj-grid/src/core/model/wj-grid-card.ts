import type { WjGridColumn } from './wj-grid-column';

/** How the grid draws its rows: a table, or one card per row when it is narrow (#328). */
export type WjGridLayout = 'table' | 'cards';

/** The context of a card template: one row, drawn as one card (#328). */
export interface WjGridCardContext<T> {
  /** The row. */
  readonly $implicit: T;
  /** The row, by name. */
  readonly row: T;
  /** The columns a card shows, in display order, the one that titles the card included. */
  readonly columns: readonly WjGridColumn<T>[];
  /** A column's value as its table cell shows it: `format`, else the default text. */
  readonly text: (column: WjGridColumn<T>) => string;
  /** The row's section, so a template can style pinned rows such as totals. */
  readonly section: 'top' | 'data' | 'bottom';
}
