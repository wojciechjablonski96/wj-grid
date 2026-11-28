import { WJ_GRID_EN } from '../../core/i18n/wj-grid-texts';
import type { WjGridColumn } from '../../core/model/wj-grid-column';
import { widthMenuItems } from './width-menu-items';

/* The width items of a header's menu (docs/designs/wj-grid-265-header-menu.md § 2, D7). */

interface Row {
  a: string;
}

const T = WJ_GRID_EN.texts;

const COLUMNS: WjGridColumn<Row>[] = [
  { id: 'a', header: 'A', field: 'a', resizable: true },
  { id: 'b', header: 'B', field: 'a', resizable: true },
  { id: 'plain', header: 'Plain', field: 'a', sortable: true },
];

function itemsOf(id: string, widths: Record<string, number> = {}) {
  return widthMenuItems(
    COLUMNS.find((c) => c.id === id)!,
    COLUMNS,
    widths,
    T,
  );
}

function disabled(id: string, widths: Record<string, number> = {}): Record<string, boolean> {
  return Object.fromEntries(itemsOf(id, widths).map((i) => [i.id, !!i.disabled]));
}

describe('widthMenuItems', () => {
  it('agrees with offersItems: items exactly for a resizable column', () => {
    expect(itemsOf('a').length).toBeGreaterThan(0);
    expect(itemsOf('plain', { a: 12 })).toEqual([]);
  });

  it('lists the width commands of a resizable column, in order, in one group', () => {
    expect(itemsOf('a').map((i) => [i.id, i.label, i.kind, i.group])).toEqual([
      ['resize', T.menuResize, 'command', 'width'],
      ['fit', T.menuFit, 'command', 'width'],
      ['reset-width', T.menuResetWidth, 'command', 'width'],
      ['reset-all-widths', T.menuResetAllWidths, 'command', 'width'],
    ]);
  });

  it('disables both resets without any entry; Resize and Fit never', () => {
    expect(disabled('a')).toEqual({
      resize: false,
      fit: false,
      'reset-width': true,
      'reset-all-widths': true,
    });
  });

  it("enables Reset width with the column's own entry", () => {
    expect(disabled('a', { a: 12 })['reset-width']).toBe(false);
    expect(disabled('b', { a: 12 })['reset-width']).toBe(true);
  });

  it('enables Reset all with an entry of any declared resizable column', () => {
    expect(disabled('b', { a: 12 })['reset-all-widths']).toBe(false);
  });

  it('keeps Reset all disabled with entries only for unknown or non-resizable columns', () => {
    expect(disabled('a', { gone: 12, plain: 9 })['reset-all-widths']).toBe(true);
  });
});
