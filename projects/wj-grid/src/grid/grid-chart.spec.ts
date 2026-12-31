import type { CellMenuCommands } from '../core/contracts/cell-menu-commands';
import type { ChartPort } from '../core/contracts/chart-port';
import type { ChartColumn, ChartRow } from '../core/logic/chart-cells';
import {
  chartPort,
  CITY,
  COSTS,
  COUNTRY,
  markCells,
  markedIn,
  SALES,
  type Shop,
  SHOP_COLUMNS,
  SHOPS,
  showShops,
} from './testing/chart-host';
import { contextMenu, menuLabels } from './testing/cell-menu';
import { active, cell, item, settle } from './testing/grid-dom';
import { showPivot } from './testing/pivot-host';

/* What the grid gives `wj-grid-chart` (#891). Row 1 is the header. */

const column = (port: ChartPort, id: string): ChartColumn =>
  port.source().columns.find((one) => one.id === id)!;

const row = (port: ChartPort, key: unknown): ChartRow => port.source().rowsOf([key])[0];

/** A chart that offers one item in the menu of cells. */
const CHART: CellMenuCommands = {
  menuItems: () => [{ id: 'draw', label: 'Draw', icon: 'copy', kind: 'command', group: 'cells' }],
  runMenuItem: () => undefined,
};

describe('the marked cells for a chart (#891, D5)', () => {
  it('are by the keys of their rows and the ids of their columns', async () => {
    const { host } = await showShops();
    const port = chartPort(host.grid());
    expect(port.marked()).toBeNull();

    await markCells([1, CITY], [2, SALES]);

    expect(port.marked()).toEqual({
      rowKeys: [2, 3],
      columnIds: ['city', 'country', 'sales'],
    });
  });

  it('are the same object after an edit, and go with the mark', async () => {
    const { host } = await showShops();
    const port = chartPort(host.grid());
    await markCells([0, SALES], [1, SALES]);
    const marked = port.marked();

    host.rows.set(SHOPS.map((shop) => ({ ...shop, sales: 1 })));
    await settle();
    expect(port.marked()).toBe(marked);

    host.rows.set([SHOPS[0], { ...SHOPS[2], id: 9 }, SHOPS[1]]);
    await settle();
    expect(port.marked()).toBeNull();
  });

  it('are two at least', async () => {
    const { host } = await showShops((shops) =>
      shops.columns.set([{ id: 'number', header: 'No.', rowNumber: true }, ...SHOP_COLUMNS]),
    );
    const port = chartPort(host.grid());
    await markCells([0, SALES], [0, SALES]);
    expect(port.marked()).toBeNull();
    await markCells([0, SALES], [0, COSTS]);
    expect(port.marked()?.columnIds).toEqual(['country', 'sales']);
  });

  it('are of no row that the app draws whole', async () => {
    const { host } = await showShops((shops) => shops.isFullWidthRow.set(({ id }) => id === 2));
    await markCells([0, SALES], [2, SALES]);
    expect(chartPort(host.grid()).marked()?.rowKeys).toEqual([1, 3]);
  });

  it('are of groups too, and a footer is its group', async () => {
    const { host } = await showShops((shops) => {
      shops.groupBy.set(['country']);
      shops.footers.set(true);
    });
    // Norway, Bergen, Oslo, the footer of Norway, Portugal.
    await markCells([0, SALES], [4, SALES]);
    expect(markedIn(chartPort(host.grid()))?.rowKeys).toEqual(['Norway', 1, 3, 'Portugal']);
  });

  it('are none when a group and its footer are all there is', async () => {
    const { host } = await showShops((shops) => {
      shops.groupBy.set(['country']);
      shops.footers.set(true);
      shops.rows.set([SHOPS[0]]);
      shops.isFullWidthRow.set(() => true);
    });
    // Norway, a row that is drawn whole, the footer of Norway.
    await markCells([0, SALES], [2, SALES]);
    expect(chartPort(host.grid()).marked()).toBeNull();
  });
});

describe('the columns of a chart', () => {
  it('are all but those of controls, by the names that are drawn', async () => {
    const { host } = await showShops((shops) => {
      shops.columnGroups.set([
        { id: 'money', header: 'Money' },
        { id: 'year', header: 'The year 2026', shortHeader: '2026', parent: 'money' },
      ]);
      shops.columns.set([
        { id: 'pick', header: 'Select', rowSelector: true },
        ...SHOP_COLUMNS.slice(0, 2),
        { ...SHOP_COLUMNS[SALES], columnGroup: 'year' },
        { ...SHOP_COLUMNS[COSTS], columnGroup: 'money', shortHeader: 'Cost' },
      ]);
    });
    const { columns } = chartPort(host.grid()).source();
    expect(columns.map(({ names }) => names)).toEqual([
      ['City'],
      ['Country'],
      ['Money', '2026', 'Sales'],
      ['Money', 'Cost'],
    ]);
    expect(columns.map(({ isRowHeader }) => isRowHeader)).toEqual([true, false, false, false]);
    expect(columns.every(({ parts }) => parts.size === 0)).toBe(true);
  });

  it('come as they are displayed, so the first row header is the one of the grid', async () => {
    const { host } = await showShops((shops) => {
      shops.columns.set(SHOP_COLUMNS.map((one, at) => ({ ...one, rowHeader: at < 2 })));
      shops.order.set(['country', 'city', 'sales', 'costs']);
    });
    const { columns } = chartPort(host.grid()).source();
    expect(columns.map(({ id }) => id)).toEqual(['country', 'city', 'sales', 'costs']);
  });

  it('are there when they are hidden, and say so', async () => {
    const { host } = await showShops((shops) => {
      shops.columns.set(SHOP_COLUMNS.map((one) => ({ ...one, hideable: true })));
      shops.visibility.set({ costs: false });
    });
    const port = chartPort(host.grid());
    expect(column(port, 'costs').isShown).toBe(false);
    expect(column(port, 'sales').isShown).toBe(true);
  });

  it('of a pivot are the made ones, which say what they are the total of', async () => {
    const { host } = await showPivot();
    const { columns } = chartPort(host.grid()).source();
    const total = columns.find(({ parts }) => parts.size > 0)!;
    const years = columns.filter(({ id }) => total.parts.has(id));
    expect(years.map(({ names }) => names[0])).toEqual(['2025', '2026']);
  });
});

describe('the rows of a chart', () => {
  it('come in the order of the keys, without those that are gone', async () => {
    const { host } = await showShops();
    const rows = chartPort(host.grid()).source().rowsOf([4, 'none', 1]);
    expect(rows.map(({ key }) => key)).toEqual([4, 1]);
    expect(rows[0].cell('sales')).toEqual({ value: 10, isWrong: false });
    expect(rows[0].text('city')).toBe('Faro');
    expect(rows[0].names).toBeNull();
    expect(rows[0].cell('none')).toMatchObject({ value: null, isWrong: false });
  });

  it('are those that the filters leave, on every page and in closed groups', async () => {
    const { host } = await showShops((shops) => {
      shops.pageSize.set(2);
      shops.openRowGroups.set({});
      shops.quickFilter.set('port');
    });
    const port = chartPort(host.grid());
    const keysNow = (): unknown[] =>
      port
        .source()
        .rowsOf([1, 2, 3, 4])
        .map(({ key }) => key);
    expect(keysNow()).toEqual([2, 4]);

    host.quickFilter.set('');
    await settle();
    expect(keysNow()).toEqual([1, 2, 3, 4]);
  });

  it('of a tree are those shown for the ones under them too', async () => {
    const { host } = await showShops((shops) => {
      shops.rows.set(SHOPS.map((shop) => ({ ...shop, parent: shop.id === 4 ? 1 : undefined })));
      shops.parentId.set(({ parent }) => parent);
      shops.quickFilter.set('faro');
    });
    const rows = chartPort(host.grid()).source().rowsOf([1, 2, 4]);
    expect(rows.map(({ key }) => key)).toEqual([1, 4]);
  });

  it('are none that the app draws whole', async () => {
    const { host } = await showShops((shops) => shops.isFullWidthRow.set(({ id }) => id === 2));
    expect(chartPort(host.grid()).source().rowsOf([2])).toEqual([]);
  });

  it('have no value where a cell is covered', async () => {
    const { host } = await showShops((shops) =>
      shops.columns.set([
        {
          ...SHOP_COLUMNS[CITY],
          spanColumns: ({ id }: Shop) => (id === 1 ? ['country', 'sales'] : []),
        },
        ...SHOP_COLUMNS.slice(1),
      ]),
    );
    const port = chartPort(host.grid());
    expect(row(port, 1).cell('sales')).toMatchObject({ value: null, isWrong: false });
    expect(row(port, 1).text('sales')).toBe('');
    expect(row(port, 2).cell('sales').value).toBe(60);
  });

  it('say when a formula is wrong', async () => {
    const { host } = await showShops((shops) => {
      shops.hasFormulas.set(true);
      shops.columns.set([
        ...SHOP_COLUMNS.slice(0, SALES),
        { ...SHOP_COLUMNS[SALES], editable: true, formulas: true },
      ]);
      shops.rows.set([{ ...SHOPS[0], sales: '=[costs]"99"' }, ...SHOPS.slice(1)]);
      shops.groupBy.set(['country']);
    });
    const port = chartPort(host.grid());
    expect(row(port, 1).cell('sales')).toEqual({ value: null, isWrong: true });
    await markCells([0, SALES], [3, SALES]);
    const [norway] = port.source().rowsOf(port.marked()!.rowKeys);
    expect(norway.cell('sales')).toMatchObject({ value: null, isWrong: true });
  });

  it('of groups have the names around them, and their totals', async () => {
    const { host } = await showShops((shops) => {
      shops.groupBy.set(['country', 'city']);
      shops.columns.set([
        { ...SHOP_COLUMNS[CITY], groupable: true, rowHeader: false },
        ...SHOP_COLUMNS.slice(1),
      ]);
    });
    const port = chartPort(host.grid());
    // Norway, Bergen, its row.
    await markCells([0, SALES], [2, SALES]);
    const [norway, bergen, first] = port.source().rowsOf(port.marked()!.rowKeys);
    expect(norway.names).toEqual(['Norway']);
    expect(norway.groupKeys).toEqual([]);
    expect(norway.cell('sales').value).toBe(60);
    expect(norway.text('sales')).toBe('60');
    // Without `aggregate` there is no total.
    expect(norway.cell('costs').value).toBeNull();
    expect(bergen.names).toEqual(['Norway', 'Bergen']);
    expect(bergen.groupKeys).toEqual([norway.key]);
    expect(first.groupKeys).toEqual([norway.key, bergen.key]);
  });

  it('of a pivot are its groups alone', async () => {
    const { host } = await showPivot();
    const port = chartPort(host.grid());
    await markCells([0, 0], [1, 1]);
    const { rowsOf, columns } = port.source();
    const year = columns.find(({ names }) => names[0] === '2025')!;
    const rows = rowsOf([1, ...port.marked()!.rowKeys]);
    expect(rows.map(({ names }) => names)).toEqual([['A'], ['B']]);
    expect(rows.map((one) => one.cell(year.id).value)).toEqual([8, 2]);
  });
});

describe('the source of a chart', () => {
  it('is another one once a row, a group or a column changes', async () => {
    const { host } = await showShops();
    const port = chartPort(host.grid());
    let last = port.source();
    const isAnother = async (): Promise<boolean> => {
      await settle();
      const before = last;
      last = port.source();
      return last !== before;
    };
    expect(await isAnother()).toBe(false);
    host.rows.set([...SHOPS]);
    expect(await isAnother()).toBe(true);
    host.groupBy.set(['country']);
    expect(await isAnother()).toBe(true);
    host.columns.set([...SHOP_COLUMNS]);
    expect(await isAnother()).toBe(true);
  });

  it('reads no value', async () => {
    const value = vi.fn((shop: Shop) => shop.costs);
    const { host } = await showShops((shops) =>
      shops.columns.set([...SHOP_COLUMNS.slice(0, COSTS), { id: 'costs', header: 'Costs', value }]),
    );
    value.mockClear();
    const rows = chartPort(host.grid()).source().rowsOf([1, 2]);
    expect(value).not.toHaveBeenCalled();
    rows[0].cell('costs');
    expect(value).toHaveBeenCalledOnce();
  });
});

describe('the place of a chart in the grid', () => {
  it('is one: a second chart is refused, until the first one goes', async () => {
    const { host } = await showShops();
    const port = chartPort(host.grid());
    const leave = port.bind(CHART, () => undefined)!;
    expect(port.bind(CHART, () => undefined)).toBeNull();
    leave();
    expect(port.bind(CHART, () => undefined)).not.toBeNull();
  });

  it('hears that the grid is destroyed, but not after it has left', async () => {
    const { fixture, host } = await showShops();
    const port = chartPort(host.grid());
    const first = vi.fn();
    const second = vi.fn();
    port.bind(CHART, first)!();
    port.bind(CHART, second);
    fixture.destroy();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });

  it('has items in the menu of cells, and they run on the cell', async () => {
    const { host } = await showShops();
    const run = vi.fn();
    const leave = chartPort(host.grid()).bind({ ...CHART, runMenuItem: run }, () => undefined)!;
    await contextMenu(cell(2, SALES));
    expect(menuLabels()).toContain('Draw');
    item('Draw').click();
    await settle();
    expect(run).toHaveBeenCalledExactlyOnceWith('draw', { row: 0, column: SALES });

    leave();
    await contextMenu(cell(2, SALES));
    expect(menuLabels()).not.toContain('Draw');
  });

  it('gives the focus back to the active cell', async () => {
    const { host } = await showShops();
    await markCells([1, COUNTRY], [1, COUNTRY]);
    (document.activeElement as HTMLElement).blur();
    chartPort(host.grid()).focusCell();
    await settle();
    expect(active()).toBe(cell(3, COUNTRY));
  });
});
