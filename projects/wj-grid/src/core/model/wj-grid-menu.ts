import type { WjGridCellRange } from './wj-grid-cell-range';

/** An item the app puts in a menu of the grid. */
export interface WjGridMenuItem {
  /** Already translated; unique among the items returned. */
  readonly label: string;
  /** Called when the user chooses the item: the menu is closed, and focus is back on its cell. */
  run(): void;
  /** Shown, but not to be chosen. */
  readonly disabled?: boolean;
  /** A short line under the label, such as why the item is disabled. */
  readonly hint?: string;
  /**
   * The address of an SVG image, shown before the label in the colour of the text. It is
   * decoration: the label says it all.
   */
  readonly icon?: string;
  /** Draws a line before the item. */
  readonly startsGroup?: boolean;
}

/** The cell a menu is opened on. */
export interface WjGridCellMenuContext<T> {
  /** The app's row object. */
  readonly row: T;
  /** The id of the column the cell is in. */
  readonly columnId: string;
  /** The marked cells (`cellSelection`), when the menu is opened on one of them. */
  readonly range: WjGridCellRange<T> | null;
}

/** The app's items for a cell; asked once, when the menu opens. */
export type WjGridCellMenu<T> = (context: WjGridCellMenuContext<T>) => readonly WjGridMenuItem[];

/** The app's items for a column, at the end of its header menu. */
export type WjGridHeaderMenu = (columnId: string) => readonly WjGridMenuItem[];
