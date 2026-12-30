import type { GroupTarget } from '../logic/header-target';
import type { WjGridResolvedColumn } from '../angular/wj-grid-resolved-column';
import type { WjGridColumn } from '../angular/wj-grid-column';
import type { IconName } from '../logic/icon-paths';

/** Items of different groups are separated in the menu. */
export type MenuGroup = 'sort' | 'filter' | 'rows' | 'width' | 'pin' | 'column' | 'app' | 'cells';

/** One item of a menu. */
export interface MenuItem {
  /** Unique within its contributor, e.g. `'sort-asc'`. */
  readonly id: string;
  readonly label: string;
  /**
   * A command runs and closes the menu; a radio shows a checked state (the sort direction); a
   * caption is text, never focused or chosen, that describes the radios of its contributor.
   */
  readonly kind: 'command' | 'radio' | 'caption';
  readonly group: MenuGroup;
  /** Separated from the item before it, though of the same group. */
  readonly startsGroup?: boolean;
  /** Radios only. */
  readonly checked?: boolean;
  /** A disabled item is still a stop for the arrows, and does nothing when chosen. */
  readonly disabled?: boolean;
  /** A short line under the label, read as the item's description. */
  readonly hint?: string;
  /** Every item of the grid has one, but a caption (#856, D6). */
  readonly icon?: IconName;
  /** The icon of an item of the app: the address of an SVG image (#856, D7). */
  readonly iconUrl?: string;
}

/** A group cell whose menu is built: its fragment and the columns it spans (#449). */
export interface MenuFragment<T> {
  readonly target: GroupTarget;
  readonly header: string;
  /** The shown columns the fragment spans, in order. */
  readonly columns: readonly WjGridResolvedColumn<T>[];
}

/**
 * A part of the grid that puts items in the header menu and runs them (ADR-0007). The grid
 * lists the contributors in menu order.
 */
export interface MenuContributor<T> {
  /** Whether this contributor alone gives the declared column a menu, hidden or not. */
  offersItems(column: WjGridColumn<T>): boolean;
  /** The items for a column whose menu exists; built only while the menu is open. */
  menuItems(column: WjGridResolvedColumn<T>): readonly MenuItem[];
  /** Runs one of this contributor's items, after the menu has closed. */
  runMenuItem(columnId: string, id: string): void;
  /** Whether this contributor gives a group cell a menu (#449, D4). */
  offersGroupItems(fragment: MenuFragment<T>): boolean;
  /** The items for a group cell whose menu exists; built only while the menu is open. */
  groupMenuItems(fragment: MenuFragment<T>): readonly MenuItem[];
  /** Runs one of this contributor's group items, after the menu has closed. */
  runGroupMenuItem(fragment: MenuFragment<T>, id: string): void;
}
