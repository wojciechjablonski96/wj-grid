import {
  COSTS,
  COST_COLUMNS,
  type CostLine,
  cellOf,
  rowNumbers,
  showFormulas,
} from './testing/formulas-host';
import { cell, press, settle } from './testing/grid-dom';

/* The numbers of the rows, which are the addresses of the sheet (#887, D5), on a real grid. */

describe('the row numbers with formulas (#887, D5)', () => {
  it('stay with their rows when these are sorted or filtered', async () => {
    const { host } = await showFormulas((given) =>
      given.sort.set([{ columnId: 'total', direction: 'desc' }]),
    );
    expect(rowNumbers()).toEqual(['4', '1', '2', '3']);
    host.sort.set([]);
    host.rowFilter.set((row) => row.item === 'Chair');
    await settle();
    expect(rowNumbers()).toEqual(['2', '4']);
  });

  it('are those of the rows in groups and in a tree', async () => {
    const { host } = await showFormulas((given) => given.groupBy.set(['item']));
    expect(rowNumbers()).toEqual(['', '2', '4', '', '1', '3']);
    host.groupBy.set([]);
    host.rows.set(COSTS.map((row, index) => (index === 3 ? { ...row, parent: 'R-1' } : row)));
    host.parentId.set((row) => row.parent);
    await settle();
    expect(rowNumbers()).toEqual(['1', '4', '2', '3']);
  });

  it('have no sign for thousands, as in a formula, and room for the last one', async () => {
    const row = (index: number): CostLine => ({ ...COSTS[0], id: `R-${index}` });
    await showFormulas((given) => {
      given.rows.set(Array.from({ length: 1200 }, (_, index) => row(index)));
      given.rowFilter.set(({ id }) => id === 'R-1199');
    });
    const last = cell(2, 0);
    expect(last.textContent.trim()).toBe('1200');
    expect(last.scrollWidth).toBeLessThanOrEqual(last.clientWidth);
  });

  it('are blank for a pinned copy of a row, also while a formula is written (#991)', async () => {
    await showFormulas((given) => given.pinned.set([{ ...COSTS[1] }]));
    expect(rowNumbers()).toEqual(['1', '2', '3', '4', '']);
    cellOf('Total', 2).focus();
    await press('=');
    expect(document.querySelector('textarea')?.value).toBe('=');
    expect(rowNumbers()).toEqual(['1', '2', '3', '4', '']);
  });

  it('are blank for a pinned row that is not in the sheet, whose own cells still work', async () => {
    const own: CostLine = {
      id: 'sum',
      item: 'All',
      price: 2,
      quantity: 3,
      total: '=[price] * [quantity] + SUM([total]"R-1":[total]"R-2")',
    };
    const { host } = await showFormulas((given) => given.pinned.set([own]));
    expect(rowNumbers().at(-1)).toBe('');
    expect(cellOf('Total', 6).textContent.trim()).toBe('116');
    host.pinned.set([COSTS[1]]);
    await settle();
    expect(rowNumbers().at(-1)).toBe('2');
  });

  it('are places again without the component, or without a column of formulas', async () => {
    const { host } = await showFormulas((given) => {
      given.hasFormulas.set(false);
      given.sort.set([{ columnId: 'quantity', direction: 'desc' }]);
    });
    expect(rowNumbers()).toEqual(['1', '2', '3', '4']);
    host.hasFormulas.set(true);
    await settle();
    expect(rowNumbers()[0]).toBe('2');
    host.columns.set(COST_COLUMNS.map((column) => ({ ...column, formulas: false })));
    await settle();
    expect(rowNumbers()).toEqual(['1', '2', '3', '4']);
  });
});
