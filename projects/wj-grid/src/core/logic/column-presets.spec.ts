import { TemplateRef } from '@angular/core';

import { resolveColumn } from './resolve-column';
import { WjGridCellContext, WjGridColumn } from '../model/wj-grid-column';
import { WJ_GRID_EN } from '../i18n/wj-grid-texts';

// The recipe of the TSDoc of WjGridColumn ("Reusing column settings"), with the same names:
// keep the two in sync.
type ColumnPreset<T = unknown> = Omit<Partial<WjGridColumn<T>>, 'id' | 'header' | 'field'>;

interface Order {
  total: number;
  tax: number;
  note: string;
}

const MONEY = {
  type: 'number',
  format: (value) => (typeof value === 'number' ? value.toFixed(2) : ''),
  width: 8,
} satisfies ColumnPreset;
const GRID_DEFAULTS = { sortable: true, resizable: true } satisfies ColumnPreset;

function actions<T>(cell: TemplateRef<WjGridCellContext<T>>): ColumnPreset<T> {
  return { cell, width: 12, sortable: false };
}

const resolve = (column: WjGridColumn<Order>) => resolveColumn(column, 'en-US', WJ_GRID_EN.texts);

describe('column presets', () => {
  it('combine as grid defaults < preset < column, over the defaults of type', () => {
    const declared: readonly WjGridColumn<Order>[] = [
      { ...MONEY, id: 'total', header: 'Total', field: 'total' },
      { ...MONEY, id: 'tax', header: 'Tax', field: 'tax', width: 6 },
      { id: 'note', header: 'Note', field: 'note', sortable: false },
    ];
    const [total, tax, note] = declared.map((column) => ({ ...GRID_DEFAULTS, ...column }));

    expect(resolve(total).align).toBe('end'); // built-in default of type 'number'
    expect(resolve(total).flex).toBe('0 0 8rem'); // the preset's width
    expect(resolve(tax).flex).toBe('0 0 6rem'); // the column's own width wins
    expect(resolve(total).text({ total: 3, tax: 0, note: '' })).toBe('3.00'); // preset format
    expect([total.sortable, total.resizable]).toEqual([true, true]); // grid defaults
    expect([note.sortable, note.resizable]).toEqual([false, true]); // the column wins
  });

  it('compiles the documented forms and rejects what they must not allow', () => {
    const cell = null as unknown as TemplateRef<WjGridCellContext<Order>>;
    const withCell: WjGridColumn<Order> = { ...actions(cell), id: 'a', header: 'A' };
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the rest drops width
    const { width, ...flexible } = MONEY;

    const shared = {
      // @ts-expect-error -- a preset must not set id
      id: 'x',
      sortable: true,
    } satisfies ColumnPreset;
    const tooMuch = <T>(column: TemplateRef<WjGridCellContext<T>>): ColumnPreset<T> => ({
      cell: column,
      // @ts-expect-error -- a factory must not set id
      id: 'x',
    });
    const loose = { type: 'number' };
    // @ts-expect-error -- without satisfies, type widens to string
    const widened: WjGridColumn<Order> = { ...loose, id: 'w', header: 'W' };
    // @ts-expect-error -- a column needs its own id
    const noId: WjGridColumn<Order> = { ...MONEY, header: 'N' };
    const raw = [{ id: 'u', header: 'U', field: 'total' }];
    const untyped = raw.map((column) => ({ ...GRID_DEFAULTS, ...column }));
    // @ts-expect-error -- a list not typed before the map widens field to string
    const fromUntyped: readonly WjGridColumn<Order>[] = untyped;
    const anyRow = null as unknown as TemplateRef<WjGridCellContext<unknown>>;
    // @ts-expect-error -- a template typed on unknown rows does not fit an Order column
    const unknownCell: WjGridColumn<Order> = { id: 'c', header: 'C', cell: anyRow };

    expect('width' in flexible).toBe(false);
    expect([withCell, shared, tooMuch, widened, noId, fromUntyped, unknownCell]).toHaveLength(7);
  });
});
