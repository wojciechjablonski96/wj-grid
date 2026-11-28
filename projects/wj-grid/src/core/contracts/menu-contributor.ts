import type { WjGridResolvedColumn } from '../logic/resolve-column';
import type { WjGridColumn } from '../model/wj-grid-column';

/** Items of different groups are separated in the header menu. */
export type MenuGroup = 'sort' | 'width' | 'pin' | 'column';

/** One item of a header's menu (docs/designs/wj-grid-265-header-menu.md). */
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
  /** Radios only. */
  readonly checked?: boolean;
  /** A disabled item is still a stop for the arrows, and does nothing when chosen. */
  readonly disabled?: boolean;
  /** A short line under the label, read as the item's description (#263 D8). */
  readonly hint?: string;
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
}
