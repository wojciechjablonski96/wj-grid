import type { Signal } from '@angular/core';
import type { WjGridState } from '../model/wj-grid-state';
import type { WjGridTable, WjGridTableOptions } from '../model/wj-grid-table';

/**
 * Commands an app can send to a grid. The grid
 * emits this object once, through its `apiReady` output, after its first render:
 *
 * ```html
 * <wj-grid [columns]="columns" [rows]="rows" (apiReady)="gridApi = $event" />
 * <button type="button" (click)="gridApi?.openColumnChooser()">Columns</button>
 * ```
 *
 * `T` is the row type, as on the grid. Calls after the
 * grid is destroyed do nothing.
 */
export interface WjGridApi<T> {
  /**
   * Opens the column chooser, as the Columns… menu item does. It ends a resize in progress and
   * closes an open header menu first. When the dialog closes, focus returns to the element that
   * had it when this was called. Does nothing while a dialog of the grid is open, or when no column
   * is `hideable` and `reorderColumns` is off (a warning in dev mode).
   */
  openColumnChooser(): void;

  /**
   * Opens the filter dialog of a column, as the Filter… menu item does (#273): for cards, which
   * have no header menu, or for the app's own button. A hidden column opens too, as its filter
   * still applies. Focus returns to the element that had it. Does nothing while a dialog of the
   * grid is open, or for a column that is not `filterable` (a warning in dev mode).
   */
  openColumnFilter(columnId: string): void;

  /**
   * Selects every row that passes the filters, on every page, or every row at all with
   * `selectAllRows="all"`, besides those already selected, and
   * announces how many there are: for cards, which have no header, or for the app's own button.
   * To unselect, write `[]` to `selectedKeys`. Does nothing unless `rowSelection` is `'multiple'`.
   */
  selectAll(): void;

  /**
   * Opens every group of rows there is, those in other groups too (#285). A group that comes later
   * is as `rowGroupsOpenByDefault` says.
   */
  openAllRowGroups(): void;
  /** Closes every group of rows there is; see `openAllRowGroups()`. */
  closeAllRowGroups(): void;

  /** Opens every row of a tree that has others under it (#286); while the user filters, only until the filters change. */
  openAllRows(): void;
  /** Closes them; see `openAllRows()`. */
  closeAllRows(): void;

  /**
   * Takes back the last change the user made in cells, as Ctrl+Z does, or does it again, as Ctrl+Y:
   * for cards, which have no keys for it, or for the app's own buttons. The grid asks for the
   * values with `cellsChange`. Nothing happens unless the `undo` input is on, nor while a cell is edited.
   */
  undo(): void;
  /** Does again what was taken back last, as Ctrl+Y does; see `undo()`. */
  redo(): void;
  /** Whether there is a change to take back. */
  readonly canUndo: Signal<boolean>;
  /** Whether there is a change to do again. */
  readonly canRedo: Signal<boolean>;

  /** Forgets the changes that could be taken back: when the app saves, refuses a change, or shows
   * other rows. */
  clearHistory(): void;

  /**
   * The grid's state (#266): every field of `WjGridState`, each the current value of its model,
   * empty ones included. Plain data, ready for `JSON.stringify`.
   */
  getState(): WjGridState;

  /**
   * Shows a saved state: every model is written from its field, or emptied when the field is
   * absent, so `{ sort }` also resets widths, order, visibility, pins and open groups. A model
   * that would not change is not written. A resize, a move or a drag in progress is cancelled
   * first. Malformed fields and entries are dropped, with a warning in development. It emits the
   * models' change events, but not `stateChange`, and announces nothing: the app names what it
   * restored.
   */
  setState(state: WjGridState): void;

  /**
   * What the grid shows, as plain data to write a file from (#290): the rows that pass the filters,
   * on every page and in closed groups too, in the order of the sort, with groups, totals and pinned
   * rows. `wjGridCsv` writes it. It is made at each call, which takes a while with many rows. Rows of a server are only
   * those loaded: ask it for all of them, and give them in `rows`. Empty once the grid is destroyed.
   */
  getTable(options?: WjGridTableOptions<T>): WjGridTable;
}
