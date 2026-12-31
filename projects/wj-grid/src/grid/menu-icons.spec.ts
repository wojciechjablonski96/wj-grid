import type { WjGridColumn } from '../core/angular/wj-grid-column';
import type { MenuItem } from '../core/contracts/menu-contributor';
import { WJ_GRID_EN } from '../core/i18n/wj-grid-texts';
import type { WjGridSortDirection } from '../core/model/wj-grid-sort';
import {
  groupColumnMenuItems,
  columnMenuItems,
} from '../features/column-chooser/column-menu-items';
import { WJ_GRID_CALCULATED_EN } from '../core/i18n/calculated-texts';
import { calculatedMenuItems } from '../features/calculated-columns/calculated-menu-items';
import { filterMenuItems } from '../features/filtering/filter-menu-items';
import { type PinMenuState, pinMenuItems } from '../features/pinning/pin-menu-items';
import { moveMenuItems } from '../features/reordering/move-menu-items';
import { groupWidthMenuItems, widthMenuItems } from '../features/resizing/width-menu-items';
import { groupMenuItems } from '../features/row-grouping/group-menu-items';
import { sortMenuItems } from '../features/sorting/sort-menu-items';

/* The icons of the header menu's items (#856, D6). Those of a cell are in cell-menu.spec.ts. */

const T = WJ_GRID_EN.texts;
const COLUMN: WjGridColumn<{ a: string }> = {
  id: 'a',
  header: 'A',
  field: 'a',
  sortable: true,
  filterable: true,
  groupable: true,
  resizable: true,
};

function iconsOf(...lists: (readonly MenuItem[])[]): Record<string, string | undefined> {
  return Object.fromEntries(lists.flat().map(({ id, icon }) => [id, icon]));
}

const sorted = (...ids: string[]): readonly MenuItem[] =>
  sortMenuItems(
    COLUMN,
    new Map(ids.map((id) => [id, { direction: 'asc' as WjGridSortDirection }])),
    3,
    'Sorted',
    T,
  );

const pinned = (state: Partial<PinMenuState>): readonly MenuItem[] =>
  pinMenuItems(
    { side: 'none', paused: false, canPin: { start: true, end: true }, rtl: false, ...state },
    T,
  );

describe('the icons of the header menu (#856, D6)', () => {
  it('sort: every item but the caption, which is a text', () => {
    expect(iconsOf(sorted('a'), sorted('b'))).toEqual({
      'sort-caption': undefined,
      'sort-asc': 'arrow-up',
      'sort-desc': 'arrow-down',
      'sort-remove': 'unsorted',
      'sort-add': 'plus',
    });
  });

  it('calculated columns (#886)', () => {
    const list = [{ id: 'a', header: 'A', expression: '1' }];
    expect(iconsOf(calculatedMenuItems('a', list, list.length, WJ_GRID_CALCULATED_EN))).toEqual({
      'add-calculated': 'calculate',
      'edit-calculated': 'edit',
      'remove-calculated': 'close',
    });
  });

  it('filter', () => {
    const words = new Map([
      ['a', 'x'],
      ['b', 'y'],
    ]);
    expect(iconsOf(filterMenuItems(COLUMN, words, T))).toEqual({
      'filter-open': 'filter',
      'filter-remove': 'filter-off',
      'filter-clear': 'filter-off',
    });
  });

  it('groups of rows', () => {
    const items = [groupMenuItems(COLUMN, ['b'], T), groupMenuItems(COLUMN, ['a'], T)];
    expect(iconsOf(...items)).toEqual({
      'group-by': 'group',
      'group-stop-all': 'group-off',
      'group-stop': 'group-off',
    });
  });

  it('width, of a column and of a group of columns', () => {
    const items = [
      widthMenuItems(COLUMN, [COLUMN], {}, T),
      groupWidthMenuItems([COLUMN], [COLUMN], {}, T),
    ];
    expect(iconsOf(...items)).toEqual({
      resize: 'width',
      fit: 'fit',
      'reset-width': 'undo',
      'reset-widths': 'undo',
      'reset-all-widths': 'undo',
    });
  });

  it.each<[string, Partial<PinMenuState>]>([
    ['checked', { side: 'start' }],
    ['paused', { side: 'end', paused: true }],
    ['without room', { side: null, canPin: { start: false, end: false } }],
    [
      'from right to left, where the icon is of the side that the label names',
      { side: 'start', rtl: true },
    ],
  ])('pin, %s', (_, state) => {
    expect(iconsOf(pinned(state))).toEqual({
      'pin-left': 'pin-left',
      'pin-right': 'pin-right',
      unpin: 'pin-off',
    });
  });

  it('move, hide and columns', () => {
    const group = { groupId: 'g', header: 'G', movable: true };
    const items = [
      moveMenuItems(true, 2, [group], T),
      columnMenuItems(true, true, T),
      groupColumnMenuItems('G', true, T),
    ];
    expect(iconsOf(...items)).toEqual({
      move: 'move',
      'move-group:g': 'move',
      hide: 'hide',
      'hide-group': 'hide',
      columns: 'columns',
    });
  });
});
