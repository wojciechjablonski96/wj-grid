import { TemplateRef } from '@angular/core';

/** What a column holds; it picks the default format and alignment. */
export type WjGridColumnType = 'text' | 'number' | 'date' | 'boolean';

/** Where a column's text sits: `start` and `end` follow the writing direction. */
export type WjGridAlign = 'start' | 'center' | 'end';

/** The context of a column's `cell` template. */
export interface WjGridCellContext<T> {
  /** The cell's value, before formatting (`let-value`). */
  readonly $implicit: unknown;
  /** The row the cell belongs to. */
  readonly row: T;
  /** The column the cell belongs to. */
  readonly column: WjGridColumn<T>;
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
  readonly id: string;
  /** The header text, already translated by the app. */
  readonly header: string;
  /** The property of the row to show. */
  readonly field?: keyof T & string;
  /** A computed value, for what is not a single property; wins over `field`. */
  readonly value?: (row: T) => unknown;
  /** Defaults to `text`. */
  readonly type?: WjGridColumnType;
  /** The cell's text; replaces the default format of `type`. */
  readonly format?: (value: unknown, row: T) => string;
  /**
   * A template for the cell's content, for anything richer than text. Widgets in it (buttons,
   * links, inputs) stay out of the Tab order, so the grid remains one Tab stop: Enter or F2 on
   * the cell moves focus to its first widget, Tab and Shift+Tab cycle through its widgets, and
   * Escape (or F2 again) returns to the cell. A click on a widget enters the cell too. A key the
   * content handles itself is kept by calling `preventDefault()` on its `keydown`.
   */
  readonly cell?: TemplateRef<WjGridCellContext<T>>;
  /** Alignment of header and cells; numbers default to `end`, the rest to `start`. */
  readonly align?: WjGridAlign;
  /**
   * A fixed width in rem; wins over `flex`, `minWidth` and `maxWidth` while the column is not
   * resized (see `resizable`).
   */
  readonly width?: number;
  /** The share of the free space the column takes, as in CSS `flex-grow`. Defaults to 1. */
  readonly flex?: number;
  /**
   * The narrowest a flexible column gets, in rem. Defaults to 5. On a resizable column it is also
   * the narrowest the user can make it, with or without `width`; without it the floor is 5 rem, or
   * `width` when narrower.
   */
  readonly minWidth?: number;
  /**
   * The widest a flexible column gets, in rem. On a resizable column it is also the widest the
   * user can make it, with or without `width`; without it the ceiling is 100 rem.
   */
  readonly maxWidth?: number;
  /**
   * The user can resize the column: drag the handle at the end of its header, or click the handle
   * and then click in the header row where the edge should go; on the keyboard, Ctrl+Enter
   * (Cmd+Enter on macOS) on its header. The header also gets a menu, opened from the glyph at its
   * end or with Alt+ArrowDown, Shift+F10 or ContextMenu, with Resize, Fit to content, Reset width
   * and Reset all widths (after the sort items of a sortable column); on touch, Resize in the menu is the way to resize. A double-click on the
   * handle, End in resize mode, or Fit to content fits the column to its header and rendered
   * cells; a cell template needs content with a width of its own (not stretched to the cell) to
   * fit. The result is written to the grid's `widths`, which wins over `width`, `flex`, `minWidth`
   * and `maxWidth` and stays within `minWidth` and `maxWidth`. Off by default.
   */
  readonly resizable?: boolean;
  /** Announces this column's cell as the row's header. Off by default. */
  readonly rowHeader?: boolean;
  /**
   * Hides the column while the grid is narrower than this, in rem of the grid's own width (not
   * the window's), so the same rule holds on a phone and in a narrow pane, and follows the
   * user's font size. A hidden column is not rendered, not counted in `aria-colcount` and not a
   * stop for the arrow keys; focus on it moves to the column now at its place. Hide only what is
   * secondary or shown elsewhere. Ignored on the row-header column (else the first declared
   * column), which always stays, so a row can be told apart. It wins over the grid's
   * `visibility`: a column narrower grids hide stays hidden whatever the user chose. A column with `hideBelow: 26` is hidden below
   * 26 rem, like a `width < 26rem` query. Assumes the app does not change the root font size.
   */
  readonly hideBelow?: number;
  /**
   * The column is shown until the user chooses otherwise; `false` starts it hidden. The user's
   * choice, in the grid's `visibility`, wins over it. Only a `hideable` column can start hidden:
   * on any other column `false` is ignored, with a warning in development. Default `true`.
   */
  readonly visible?: boolean;
  /**
   * The user can hide the column and show it again; the choice is written to the grid's
   * `visibility`. Ignored on the row-header column (else the first declared column), which always
   * stays. `hideBelow` still hides the column on a narrow grid, whatever the user chose. Off by
   * default.
   */
  readonly hideable?: boolean;
  /**
   * The column sorts: Enter or a click on its header sorts by it alone (again: reversed), and
   * Shift+Enter or Shift+click adds it as a further key (again: reversed, then removed). The
   * header also gets a menu, opened from the glyph at its end or with Alt+ArrowDown, Shift+F10 or
   * ContextMenu, with Sort ascending, Sort descending and Add to sort or Remove from sort, and the
   * whole sort in words. A `text` column sorts by its text, as shown; the other types by their
   * value. Off by default.
   */
  readonly sortable?: boolean;
  /**
   * Compares two values of the column (`value(row)`, or `row[field]`) in ascending order, in
   * place of the default of its `type`. Empty values (`null`, `undefined`, `''`) never reach it:
   * the grid puts them last in both directions, applies the direction and keeps ties in the
   * order of the rows input.
   */
  readonly compare?: (a: unknown, b: unknown, rowA: T, rowB: T) => number;
}
