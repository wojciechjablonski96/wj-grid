import { WjGridColumn } from '../wj-grid-column';
import { WjGridSortDirection } from '../wj-grid-sort';
import { WjGridTexts } from '../wj-grid-texts';

/** The commands of the header menu, one id per item. */
export type MenuItemId =
  | 'sort-asc'
  | 'sort-desc'
  | 'sort-add'
  | 'sort-remove'
  | 'resize'
  | 'fit'
  | 'reset-width'
  | 'reset-all-widths'
  | 'hide'
  | 'columns';

/** One item of a header's menu (docs/designs/wj-grid-265-header-menu.md). */
export interface MenuItem {
  id: MenuItemId;
  label: string;
  /** A command runs and closes the menu; a radio shows a checked state (the sort direction). */
  kind: 'command' | 'radio';
  checked?: boolean;
  /** A disabled item is still a stop for the arrows, and does nothing when chosen. */
  disabled?: boolean;
  /** Items of different groups are separated. */
  group: 'sort' | 'width' | 'column';
}

/** What the items depend on besides the column. */
export interface MenuState<T> {
  /** Every declared column, hidden ones included. */
  columns: readonly WjGridColumn<T>[];
  widths: Readonly<Record<string, number>>;
  /** The effective keys of the sort, by column id; hidden columns included. */
  sort: ReadonlyMap<string, { direction: WjGridSortDirection }>;
  /**
   * The menu offers Columns…: the chooser is available and the column has a menu (#262 D10).
   * The grid decides which columns have a menu, so a plain column never gets one for this item.
   */
  chooser: boolean;
  /** The user can hide this column: it is `hideable` and not the always-shown column. */
  hideable: boolean;
}

/** The items of a column's menu, in order: sort, width, column; none means no menu. */
export function menuItems<T>(
  column: WjGridColumn<T>,
  state: MenuState<T>,
  texts: WjGridTexts,
): MenuItem[] {
  return [
    ...sortItems(column, state, texts),
    ...widthItems(column, state, texts),
    ...columnItems(state, texts),
  ];
}

function sortItems<T>(
  column: WjGridColumn<T>,
  state: MenuState<T>,
  texts: WjGridTexts,
): MenuItem[] {
  if (!column.sortable) {
    return [];
  }
  const key = state.sort.get(column.id);
  const items: MenuItem[] = [
    {
      id: 'sort-asc',
      label: texts.menuSortAscending,
      kind: 'radio',
      checked: key?.direction === 'asc',
      group: 'sort',
    },
    {
      id: 'sort-desc',
      label: texts.menuSortDescending,
      kind: 'radio',
      checked: key?.direction === 'desc',
      group: 'sort',
    },
  ];
  if (key) {
    items.push({
      id: 'sort-remove',
      label: texts.menuRemoveFromSort,
      kind: 'command',
      group: 'sort',
    });
  } else if (state.sort.size > 0) {
    items.push({ id: 'sort-add', label: texts.menuAddToSort, kind: 'command', group: 'sort' });
  }
  return items;
}

function widthItems<T>(
  column: WjGridColumn<T>,
  state: MenuState<T>,
  texts: WjGridTexts,
): MenuItem[] {
  if (!column.resizable) {
    return [];
  }
  const anySaved = state.columns.some((c) => c.resizable && Object.hasOwn(state.widths, c.id));
  return [
    { id: 'resize', label: texts.menuResize, kind: 'command', group: 'width' },
    { id: 'fit', label: texts.menuFit, kind: 'command', group: 'width' },
    {
      id: 'reset-width',
      label: texts.menuResetWidth,
      kind: 'command',
      group: 'width',
      disabled: !Object.hasOwn(state.widths, column.id),
    },
    {
      id: 'reset-all-widths',
      label: texts.menuResetAllWidths,
      kind: 'command',
      group: 'width',
      disabled: !anySaved,
    },
  ];
}

/** Hide column and Columns… (#262 D10); PR 3 adds Move column first. */
function columnItems<T>(state: MenuState<T>, texts: WjGridTexts): MenuItem[] {
  const items: MenuItem[] = [];
  if (state.hideable) {
    items.push({ id: 'hide', label: texts.menuHide, kind: 'command', group: 'column' });
  }
  if (state.chooser) {
    items.push({ id: 'columns', label: texts.menuColumns, kind: 'command', group: 'column' });
  }
  return items;
}
