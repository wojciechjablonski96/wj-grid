import type { WjGridAggregate } from './wj-grid-aggregate';
import type { WjGridClass } from './wj-grid-class';
import type { WjGridEditorBase } from './wj-grid-editor-base';

/** What a column holds; it picks the default format and alignment. */
export type WjGridColumnType = 'text' | 'number' | 'date' | 'boolean';

/** Where a column's text sits: `start` and `end` follow the writing direction. */
export type WjGridAlign = 'start' | 'center' | 'end';

/**
 * The side a column is pinned to, in the grid's `pinning`: `start` and `end` follow the writing
 * direction; `none` unpins a column declared `pinned`.
 */
export type WjGridPin = 'start' | 'end' | 'none';

/** A value the user can choose in the filter of a column (#283). */
export interface WjGridFilterValue {
  /** What `filters` holds for it; `null` for blank. */
  readonly key: string | null;
  /** What the user reads; a blank value has the grid's own text. */
  readonly label: string;
}

/** When a column is shown, by the state of its group: see {@link WjGridColumnBase.showWhen}. */
export type WjGridShowWhen = 'open' | 'closed' | 'always';

/**
 * What a column is in every version of the grid, whatever the framework (#797). An app uses the
 * column of its framework, {@link WjGridColumn} in Angular, which says what a template is:
 * `CellTemplate` draws a cell, `EditorTemplate` edits it.
 */
export interface WjGridColumnBase<T, CellTemplate = unknown, EditorTemplate = object> {
  /** Unique among the columns; identifies the column in events and in the saved state. */
  readonly id: string;
  /** The header text, already translated by the app. */
  readonly header: string;
  /**
   * What the header shows in place of `header`, already translated, where the column is too narrow
   * for it: "T" for "Tuesday", or `''` for nothing over a column of buttons. `header` stays the
   * name of the column for screen readers, in the menus, the column chooser, the messages and
   * what is copied or exported, and the header's tooltip shows it. Let it begin as `header` does,
   * so who speaks to the computer can say what they see. Not for a `rowSelector`,
   * `rowHandle` or `rowNumber` column, whose header is never drawn.
   */
  readonly shortHeader?: string;
  /**
   * Classes for the header cell, for colour, background, font and borders. They must not
   * change height, padding, position or `overflow` (a pinned header is sticky and opaque), and
   * must not reuse the grid's own class names: `cell`, `group-cell`, `header`, `stuck`,
   * `pin-edge`, `moving`, `resizable`, `resizing`, `has-menu`, `sortable`, `handle`, `selector`.
   * A state is styled from the attributes the cell already has (`aria-sort`, `aria-expanded`,
   * `data-pin`).
   */
  readonly headerCellClass?: WjGridClass;
  /**
   * What the header means, already translated: shown in the grid's tooltip when the pointer
   * rests on the header or it takes focus, under the full header text when that is cut off or
   * shortened (`shortHeader`), and read by screen readers as the header's description. Touch has no hover, so it adds to the
   * header and never replaces it. `''` means none; a description equal to `header` is ignored,
   * with a warning in development.
   */
  readonly headerDescription?: string;
  /** The property of the row to show. */
  readonly field?: keyof T & string;
  /** A computed value, for what is not a single property; wins over `field`. */
  readonly value?: (row: T) => unknown;
  /** Defaults to `text`. */
  readonly type?: WjGridColumnType;
  /** The cell's text; replaces the default format of `type`. */
  readonly format?: (value: unknown, row: T) => string;
  /** A template for the cell's content, for anything richer than text. */
  readonly cell?: CellTemplate;
  /** Alignment of header and cells; numbers default to `end`, the rest to `start`. */
  readonly align?: WjGridAlign;
  /**
   * Whether the cell's text wraps onto more lines instead of ending in an ellipsis. While a
   * shown column wraps, each row takes the height its content needs, at least its
   * `rowMinHeight`, and the grid measures rows as they render; set `rowId` so a row keeps its
   * measured height when the rows change. In such rows only wrapped cells set the height: a
   * cell without `wrap` counts as one line, whatever its content. A wrapped column is rendered
   * in every row, even out of view, so many wrapped columns reduce what rendering only the
   * columns in view saves. Defaults to false.
   */
  readonly wrap?: boolean;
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
  /**
   * The column is pinned to the start or the end side until the user chooses otherwise: it stays
   * in view while the grid scrolls sideways, with the other pinned columns of its side. The
   * user's choice, in the grid's `pinning`, wins over it when the grid has `pinColumns`. A pinned
   * column has a fixed width (its resized width, else `width`, else `minWidth`, else 5 rem):
   * `flex` and `maxWidth` apply only while it is not stuck. When the pinned columns take more than
   * half of the grid, the end side, then the start side, stop sticking until the grid is wide
   * enough again; nothing is written. Unpinned by default.
   */
  readonly pinned?: 'start' | 'end';
  /**
   * A column of checkboxes that select the rows; its header has one for every row that passes the
   * filters, with `rowSelection="multiple"`. A click anywhere in its cells counts. `header` names
   * it for screen readers and in the column chooser, and is not drawn. Give it `width` (3 rem by
   * default), `pinned`, `hideable`, `visible`, `hideBelow`, `columnGroup` or `showWhen`: the grid
   * ignores its other options. In cards the checkbox comes first in each card. It is not drawn
   * without the grid's `rowSelection`. Mark the column that names the row as `rowHeader`: the
   * checkbox takes its text ("Select Ada Rossi").
   */
  readonly rowSelector?: boolean;
  /**
   * A column of handles that move the rows (#289), in a grid with `moveRows`; without it the column
   * is not drawn. `header` names it for screen readers and in the column chooser, and is not drawn.
   * It takes the same few options as a `rowSelector` column. In cards the handle is in each card.
   */
  readonly rowHandle?: boolean;
  /**
   * A column with the number of each row: its position among the rows that pass the filters, in the
   * order of the sort, on every page. Closed groups and closed rows of a tree count as if they were
   * open, so they leave a jump. Pinned rows, group rows and totals have none, nor do rows of a tree
   * that the filters keep only for those under them, and groups of a server from its second page on.
   * `header` names the column for screen readers and in the column chooser, and is not drawn. It
   * takes the same few options as a `rowSelector` column; without `width` it is as wide as the
   * largest number. With the grid's `cellSelection` a press on a number marks the cells of its row.
   * In cards the number is a line above the content. Copies, files and print are without it.
   */
  readonly rowNumber?: boolean;
  /**
   * The user may change the cells of this column, or those the function says. The grid changes no
   * row: it emits `cellsChange`, and the app writes. The user edits a cell in place
   * (see `editor`); in a grid with `cellSelection` they also paste (see `parse`), fill and empty the
   * marked cells. Give the grid `rowId`: with new row objects and no `rowId` the marked cells are
   * lost after each change. Needs `field` or `value`. With a mouse
   * the bottom end corner of the marked cells holds the fill handle, 1.5 rem wide: keep widgets of a
   * `cell` template away from there. Off by default.
   */
  readonly editable?: boolean | ((row: T) => boolean);
  /** How the user edits a cell of an `editable` column. Without it `type` says. */
  readonly editor?: WjGridEditorBase<EditorTemplate>;
  /**
   * The value for a text the user typed or pasted in a cell of `row`; `undefined` when it cannot be
   * read, and the cell then stays as it is: do not throw, or nothing is pasted. An empty text comes
   * as `''`. Without it a text is taken as it is (line breaks as `\n`) where the cell holds a text
   * or nothing, a number is read as the grid's locale writes it, and a boolean by its words; a
   * date, and any column with `format`, need it. Also without it, only the value of one of the
   * `options` is taken for a list, and no text when a function finds them. It is not called for the
   * text the cell shows already, nor for cells copied in the same column, which keep their value.
   */
  readonly parse?: (text: string, row: T) => unknown;
  /**
   * Why `value` may not be kept in the cell of `row`, translated, or `null`: the field of the user
   * stays open with it, and a fill or a paste leaves the cell out. Asked before `cellsChange`, about new values only, and must
   * answer at once. For a check on a server write the value, and tell the answer with `cellError`. A
   * rule about two editable columns belongs there too: a paste may change both.
   */
  readonly validate?: (value: unknown, row: T) => string | null;
  /**
   * What is wrong with the cell of `row` as it is, translated, or `null`. The cell gets an icon that
   * says it, and its tooltip too. Asked for each drawn cell, so keep it quick; what it reads from
   * signals updates the cell. When the message of a cell the user changed comes later, the grid
   * announces it, for which it needs `rowId`. A card template of yours calls it itself.
   */
  readonly cellError?: (row: T) => string | null;
  /**
   * A text that starts with `=` in this column is a formula, such as `=[price]"R-4" * 1.5`, and
   * `wj-grid-formulas` next to the grid calculates it. The row keeps the formula, which `field` or
   * `value` gives; `format`, `validate` and an `aggregate` of yours get its result. A day comes as a
   * text, `YYYY-MM-DD`, also among cells that hold a `Date`. With `editable` people write formulas
   * here, and `cellsChange` has their text. Not for a column of texts with a `format`.
   */
  readonly formulas?: boolean;
  /**
   * Shows a value once for the rows below that repeat it, as one cell over them (#288). `true` joins
   * a row to the one above when their `valueKey` is the same, blanks never; a function decides
   * itself, for a run that must end with that of another column. It is only how the cells look: each
   * row keeps its own, for the keyboard, screen readers, copying and editing, and the one with the
   * focus shows its value. Sort by the column to bring the rows together. Not in cards, nor in the
   * first column of a grid with groups, a tree or details. Asked for each drawn cell, so keep it
   * quick. A colour that `rowClass` gives a row does not show in these cells: give it with
   * `cellClass`. Off by default.
   */
  readonly spanRows?: boolean | ((row: T, above: T) => boolean);
  /**
   * The ids of the columns the cell covers in this row (#288): a leave over three days, "Total" over
   * the names. It covers those that follow it without a gap; moved, hidden or pinned apart, a column
   * shows its own cell again. A covered cell is not shown, copied nor changed, while sorting, filters
   * and totals still use its value. It is asked in pinned rows too; not in cards, nor in the first
   * column of the other rows of a grid with groups, a tree or details. Asked often, so keep it
   * quick; it may read signals.
   */
  readonly spanColumns?: (row: T) => readonly string[];
  /** Announces this column's cell as the row's header. Off by default. */
  readonly rowHeader?: boolean;
  /**
   * Hides the column while the grid is narrower than this, in rem of the grid's own width (not
   * the window's), so the same rule holds on a phone and in a narrow pane, and follows the
   * user's font size. A hidden column is not rendered, not counted in `aria-colcount` and not a
   * stop for the arrow keys; focus on it moves to the column now at its place. Hide only what is
   * secondary or shown elsewhere. Ignored on the row-header column (else the first declared
   * column that has data, so not one of the grid's own), which always stays, so a row can be told
   * apart. It wins over the grid's `visibility`: a column narrower grids hide stays hidden whatever
   * the user chose. A column with `hideBelow: 26` is hidden below 26 rem, like a `width < 26rem`
   * query. Assumes the app does not change the root font size.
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
   * `visibility`. Ignored on the row-header column (else the first declared column that has
   * data, so not one of the grid's own), which always stays. `hideBelow` still hides the column on
   * a narrow grid, whatever the user chose. Off by default.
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
   * The user can group the rows by this column, from its header menu; without it `groupBy` ignores
   * the column (#285). Rows with the same `valueKey` are a group, dates by their day.
   */
  readonly groupable?: boolean;
  /** The total of this column on group rows (#285). */
  readonly aggregate?: WjGridAggregate<T>;
  /**
   * The text of that total, never blank here. Without it `min` and `max` have the `format` of the
   * row they are from, a function the default format of the `type`, the others that of a number.
   */
  readonly aggregateFormat?: (total: unknown) => string;
  /**
   * Compares two values of the column (`value(row)`, or `row[field]`) in ascending order, in
   * place of the default of its `type`. Empty values (`null`, `undefined`, `''`) never reach it:
   * the grid puts them last in both directions, applies the direction and keeps ties in the
   * order of the rows input.
   */
  readonly compare?: (a: unknown, b: unknown, rowA: T, rowB: T) => number;
  /**
   * Whether the grid's `filters` apply to the column. A `text` column filters by its text, as
   * shown, whatever the case and the accents; the other types by their value. The text is read
   * for every row, not only for those in view. The column's header menu has Filter…. Off by
   * default.
   */
  readonly filterable?: boolean;
  /**
   * Whether the grid's `quickFilter` searches the column: yes, unless `false`, for a column of
   * buttons or an internal code. A column the user hid is not searched; one hidden by `hideBelow`
   * or in a closed group is. It searches the text `format` gives to a value: give one
   * to a column of objects or with a cell template that shows something else. A column without
   * `field` or `value` is not searched. A boolean is found by its words ("yes"), and "1234" does
   * not find "1,234".
   */
  readonly quickFilter?: boolean;
  /**
   * The text that stands for a value of the column in a filter by a set of values. Give it when
   * the values are objects, or the saved filter would hold the text shown, which changes with the
   * language. Blank values (`null`, `undefined`, `''`) never reach it. By default a date gives its
   * day (`YYYY-MM-DD`) and a string, number or boolean itself.
   */
  readonly valueKey?: (value: unknown, row: T) => string;
  /**
   * The values the user can choose in the filter, when the grid reads its rows from a server
   * (`remote`) and so does not know them. A function that reads a signal may give them later. Without it such a column
   * is filtered by condition only; a `boolean` one always offers yes, no and blank. With all the
   * rows in the grid it is not read.
   */
  readonly filterValues?: readonly WjGridFilterValue[] | (() => readonly WjGridFilterValue[]);
  /**
   * The id of the column's innermost group, among the grid's `columnGroups`: its header spans
   * the column, and the group's parents stack above it. Moving the column never changes its
   * group: moved away from the other columns of the group, the group is drawn once per piece.
   * An unknown id is ignored, with a warning in development. No group by default.
   */
  readonly columnGroup?: string;
  /**
   * When the column is shown, by the state of its group (`columnGroup`): only while the group is
   * open, only while it is closed, or always. A group with such a column can be opened and
   * closed by the user. The state never hides every column of the group: when it would, the
   * group cannot be toggled and shows its columns as if `'always'`. A group around it can still
   * hide all of them, with the `showWhen` of a group. The always-shown column ignores it, with a
   * warning in development. Default `'always'`.
   */
  readonly showWhen?: WjGridShowWhen;
}
