import { WjGridColumn } from '../wj-grid-column';
import { WJ_GRID_EN } from '../wj-grid-texts';
import { MenuItem, menuItems } from './menu-item';

/* The items of a header's menu (docs/designs/wj-grid-265-header-menu.md § 2, D7). */

interface Row {
  a: string;
  b: string;
}

const T = WJ_GRID_EN.texts;

const COLUMNS: WjGridColumn<Row>[] = [
  { id: 'a', header: 'A', field: 'a', resizable: true },
  { id: 'b', header: 'B', field: 'b', resizable: true },
  { id: 'plain', header: 'Plain', field: 'a' },
  { id: 'sorts', header: 'Sorts', field: 'a', sortable: true },
];

function itemsOf(id: string, widths: Record<string, number> = {}): MenuItem[] {
  const column = COLUMNS.find((c) => c.id === id)!;
  return menuItems(column, { columns: COLUMNS, widths }, T);
}

function disabled(items: MenuItem[]): Record<string, boolean> {
  return Object.fromEntries(items.map((i) => [i.id, !!i.disabled]));
}

describe('menuItems', () => {
  it('lists the width commands of a resizable column, in order, in one group', () => {
    const items = itemsOf('a');

    expect(items.map((i) => [i.id, i.label, i.kind, i.group])).toEqual([
      ['resize', T.menuResize, 'command', 'width'],
      ['fit', T.menuFit, 'command', 'width'],
      ['reset-width', T.menuResetWidth, 'command', 'width'],
      ['reset-all-widths', T.menuResetAllWidths, 'command', 'width'],
    ]);
  });

  it('leaves the width group out on a column that does not resize: no menu', () => {
    expect(itemsOf('plain')).toEqual([]);
    expect(itemsOf('sorts')).toEqual([]);
  });

  it('disables both resets without any entry; Resize and Fit never', () => {
    expect(disabled(itemsOf('a'))).toEqual({
      resize: false,
      fit: false,
      'reset-width': true,
      'reset-all-widths': true,
    });
  });

  it("enables Reset width with the column's own entry", () => {
    expect(disabled(itemsOf('a', { a: 12 }))['reset-width']).toBe(false);
    expect(disabled(itemsOf('b', { a: 12 }))['reset-width']).toBe(true);
  });

  it('enables Reset all with an entry of any declared resizable column', () => {
    expect(disabled(itemsOf('b', { a: 12 }))['reset-all-widths']).toBe(false);
  });

  it('keeps Reset all disabled with entries only for unknown or non-resizable columns', () => {
    const items = itemsOf('a', { gone: 12, plain: 9 });

    expect(disabled(items)['reset-all-widths']).toBe(true);
  });
});
