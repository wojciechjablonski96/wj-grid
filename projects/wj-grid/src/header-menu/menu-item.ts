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
  | 'move'
  | 'hide'
  | 'columns';

/** One item of a header's menu (docs/designs/wj-grid-265-header-menu.md). */
export interface MenuItem {
  readonly id: MenuItemId;
  readonly label: string;
  /** A command runs and closes the menu; a radio shows a checked state (the sort direction). */
  readonly kind: 'command' | 'radio';
  readonly checked?: boolean;
  /** A disabled item is still a stop for the arrows, and does nothing when chosen. */
  readonly disabled?: boolean;
  /** Items of different groups are separated. */
  readonly group: 'sort' | 'width' | 'column';
}

/** What the items depend on besides the column. */
export interface MenuState<T> {
  /** Every declared column, hidden ones included. */
  readonly columns: readonly WjGridColumn<T>[];
  readonly widths: Readonly<Record<string, number>>;
  /** The effective keys of the sort, by column id; hidden columns included. */
  readonly sort: ReadonlyMap<string, { direction: WjGridSortDirection }>;
  /**
   * The menu offers Columns…: the chooser is available and the column has a menu (#262 D10).
   * The grid decides which columns have a menu, so a plain column never gets one for this item.
   */
  readonly chooser: boolean;
  /** The user can hide this column: it is `hideable` and not the always-shown column. */
  readonly hideable: boolean;
  /** The grid has `reorderColumns`: the menu offers Move column (#262 D8, D10). */
  readonly reorder: boolean;
  /** How many columns are shown; Move column is disabled when only one is. */
  readonly shownCount: number;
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

/** Move column, Hide column and Columns… (#262 D10). */
function columnItems<T>(state: MenuState<T>, texts: WjGridTexts): MenuItem[] {
  const items: MenuItem[] = [];
  if (state.reorder) {
    items.push({
      id: 'move',
      label: texts.menuMove,
      kind: 'command',
      group: 'column',
      disabled: state.shownCount < 2,
    });
  }
  if (state.hideable) {
    items.push({ id: 'hide', label: texts.menuHide, kind: 'command', group: 'column' });
  }
  if (state.chooser) {
    items.push({ id: 'columns', label: texts.menuColumns, kind: 'command', group: 'column' });
  }
  return items;
}
