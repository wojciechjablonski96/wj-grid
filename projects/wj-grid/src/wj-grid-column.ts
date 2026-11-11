import { TemplateRef } from '@angular/core';

/** What a column holds; it picks the default format and alignment. */
export type WjGridColumnType = 'text' | 'number' | 'date' | 'boolean';

/** Where a column's text sits: `start` and `end` follow the writing direction. */
export type WjGridAlign = 'start' | 'center' | 'end';

/** The context of a column's `cell` template. */
export interface WjGridCellContext<T> {
  /** The cell's value, before formatting (`let-value`). */
  $implicit: unknown;
  /** The row the cell belongs to. */
  row: T;
  /** The column the cell belongs to. */
  column: WjGridColumn<T>;
}

/**
 * A column of the grid. Plain data: the app builds the list and hands it to the grid.
 *
 * The cell's value is `value(row)` when given, else `row[field]`. Its text is `format(value,
 * row)` when given, else the default of the column's `type`. A `cell` template, when given,
 * replaces the text.
 */
export interface WjGridColumn<T> {
  /** Unique among the columns; identifies the column in events and in the saved state. */
  id: string;
  /** The header text, already translated by the app. */
  header: string;
  /** The property of the row to show. */
  field?: keyof T & string;
  /** A computed value, for what is not a single property; wins over `field`. */
  value?: (row: T) => unknown;
  /** Defaults to `text`. */
  type?: WjGridColumnType;
  /** The cell's text; replaces the default format of `type`. */
  format?: (value: unknown, row: T) => string;
  /**
   * A template for the cell's content, for anything richer than text. Widgets in it (buttons,
   * links, inputs) stay out of the Tab order, so the grid remains one Tab stop: Enter or F2 on
   * the cell moves focus to its first widget, Tab and Shift+Tab cycle through its widgets, and
   * Escape (or F2 again) returns to the cell. A click on a widget enters the cell too. A key the
   * content handles itself is kept by calling `preventDefault()` on its `keydown`.
   */
  cell?: TemplateRef<WjGridCellContext<T>>;
  /** Alignment of header and cells; numbers default to `end`, the rest to `start`. */
  align?: WjGridAlign;
  /** A fixed width in rem; wins over `flex`, `minWidth` and `maxWidth`. */
  width?: number;
  /** The share of the free space the column takes, as in CSS `flex-grow`. Defaults to 1. */
  flex?: number;
  /** The narrowest a flexible column gets, in rem. Defaults to 5. */
  minWidth?: number;
  /** The widest a flexible column gets, in rem. */
  maxWidth?: number;
  /** Announces this column's cell as the row's header. Off by default. */
  rowHeader?: boolean;
}
