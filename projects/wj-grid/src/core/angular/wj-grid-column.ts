import type { Signal, TemplateRef } from '@angular/core';
import type { WjGridColumnBase, WjGridFilterValue } from '../model/wj-grid-column-base';
import type { WjGridEditor, WjGridEditorContext } from './wj-grid-editor';

/** The context of a column's `cell` template. */
export interface WjGridCellContext<T> {
  /** The cell's value, before formatting (`let-value`). */
  readonly $implicit: unknown;
  /** The row the cell belongs to. */
  readonly row: T;
  /**
   * The column the cell belongs to: the effective column; identity with the declared column is
   * not guaranteed.
   */
  readonly column: WjGridColumn<T>;
}

/**
 * A column of the grid. Plain data: the app builds the list and hands it to the grid.
 *
 * The cell's value is `value(row)` when given, else `row[field]`. Its text is `format(value,
 * row)` when given, else the default of the column's `type`. A `cell` template, when given,
 * replaces the text.
 *
 * Reusing column settings. The grid has no column defaults or named column types: a column is
 * plain data, so the app reuses settings with object spread. Type a shared partial column (a
 * column preset) with an app-side alias, and check each preset with `satisfies`, which keeps
 * `type: 'number'` from widening to `string`:
 * `type ColumnPreset<T = unknown> = Omit<Partial<WjGridColumn<T>>, 'id' | 'header' | 'field'>;`
 *
 * @example A preset spread into each column; the column's own keys come after it, so they win.
 * ```ts
 * const MONEY = {
 *   type: 'number',
 *   format: (value) => (typeof value === 'number' ? value.toFixed(2) : ''),
 *   width: 8,
 * } satisfies ColumnPreset;
 * const columns: readonly WjGridColumn<Order>[] = [
 *   { ...MONEY, id: 'total', header: 'Total', field: 'total' },
 *   { ...MONEY, id: 'tax', header: 'Tax', field: 'tax', width: 6 },
 * ];
 * ```
 *
 * @example Grid-wide defaults: type the list, then map it once, in a constant or a `computed()`.
 * An untyped array literal before `.map` widens `field` and `type` to `string`. Never map in a
 * template or getter: each new array re-resolves every column, including its `Intl` formatters.
 * ```ts
 * const GRID_DEFAULTS = { sortable: true, resizable: true } satisfies ColumnPreset;
 * const declared: readonly WjGridColumn<Order>[] = [ ... ];
 * const columns = declared.map((c) => ({ ...GRID_DEFAULTS, ...c }));
 * ```
 *
 * @example A preset that needs the row type (a `cell` template, or a `value` or `compare` that
 * reads the row) is a generic function: a template typed on `unknown` rows does not fit a column
 * of `Order`.
 * ```ts
 * function actions<T>(cell: TemplateRef<WjGridCellContext<T>>): ColumnPreset<T> {
 *   return { cell, width: 12, sortable: false };
 * }
 * ```
 *
 * How the spreads combine:
 * - `{ ...GRID_DEFAULTS, ...preset, ...column }`: later spreads win key by key, and the merge is
 *   shallow; the grid then fills what is still unset with the defaults of `type`. So a grid-wide
 *   `align` or `format` also applies to number and date columns: put such keys in a preset.
 * - A key set to `undefined` counts as set: it hides the inherited value, and the grid applies
 *   its own default. To drop an inherited key, copy without it:
 *   `const { width, ...flexible } = MONEY`. (`width: undefined` does the same, but does not
 *   compile under `exactOptionalPropertyTypes`.)
 * - Safe as grid-wide defaults: keys that mean the same on every column (`sortable`,
 *   `filterable`, `quickFilter`, `resizable`, `hideable`, `flex`, `minWidth`, `maxWidth`, `headerCellClass`, `groupable`). Not
 *   safe: keys that depend on a column's data or `type` (`field`, `value`, `format`, `compare`,
 *   `valueKey`, `filterValues`, `aggregate`, `aggregateFormat`, `align`, `width`,
 *   `rowHeader`, `spanRows`, `spanColumns`, `hideBelow`, `visible`, `pinned`, `columnGroup`, `showWhen`,
 *   `shortHeader`, `headerDescription`, `wrap`). A grid-wide `sortable: true`
 *   also reaches columns with no `field` or `value`: turn it off there. `hideable` has no effect on the always-shown
 *   column.
 * - "Type" means `WjGridColumnType` only. Column definitions stored as JSON name their presets;
 *   the app looks the names up in its own `Record<string, ColumnPreset>` before the columns
 *   reach the grid.
 * - `WjGridCellContext.column` and the `cellClass` column argument are the effective column;
 *   identity with the declared column is not guaranteed.
 */
export interface WjGridColumn<T> extends WjGridColumnBase<
  T,
  TemplateRef<WjGridCellContext<T>>,
  TemplateRef<WjGridEditorContext<T>>
> {
  /**
   * A template for the cell's content, for anything richer than text. Widgets in it (buttons,
   * links, inputs) stay out of the Tab order, so the grid remains one Tab stop: Enter or F2 on
   * the cell moves focus to its first widget, Tab and Shift+Tab cycle through its widgets, and
   * Escape (or F2 again) returns to the cell. A click on a widget enters the cell too. A key the
   * content handles itself is kept by calling `preventDefault()` on its `keydown`. In rows
   * sized by their content, a cell taller than one line sets its row's height only with `wrap`.
   * It also draws the pinned rows (`pinnedTopRows`, `pinnedBottomRows`): check the row when they
   * need other content, such as no actions on a totals row.
   */
  readonly cell?: TemplateRef<WjGridCellContext<T>>;
  /**
   * How the user edits a cell of an `editable` column: `'largeText'` for several lines, `options`
   * for a list, with `searchable` when it is long, or for a function that finds the options on a
   * server; a template for a control of your own. Without it `type` says: a field for a text, a
   * number or a date, a checkbox for a boolean. Without `parse` a text field needs a text or
   * nothing in the cell, a number field a number, a date field a `Date` or `YYYY-MM-DD`: other
   * cells have no editor, and an empty date gets `YYYY-MM-DD`.
   */
  readonly editor?: WjGridEditor<T>;
  /**
   * The values the user can choose in the filter, when the grid reads its rows from a server
   * (`remote`) and so does not know them. A signal may give them later. Without it such a column
   * is filtered by condition only; a `boolean` one always offers yes, no and blank. With all the
   * rows in the grid it is not read.
   */
  readonly filterValues?: readonly WjGridFilterValue[] | Signal<readonly WjGridFilterValue[]>;
}
