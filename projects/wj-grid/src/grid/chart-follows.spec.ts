import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { wjGridRemoteRows } from '@wojciechjablonski/grid-angular';
import { menuLabels, rightClick } from './testing/cell-menu';
import {
  COSTS,
  ChartHost,
  SALES,
  SHOPS,
  SHOP_COLUMNS,
  chart,
  chartBeside,
  chartButton,
  chartStatus,
  chartTable,
  drawingLabel,
  drawnChart,
  fakeClock,
  legend,
  legendHeading,
  markCells,
  pass,
  sentences,
  showChart,
} from './testing/chart-host';
import { behind, contrast } from './testing/contrast';
import { cell, gridElement, settle } from './testing/grid-dom';
import { SHIFTS, type Shift, showPivot } from './testing/pivot-host';

/* How a chart goes on with its grid (#891, D4); the chart itself is in chart.spec.ts. */

const ITEM = 'Chart of these cells';
const EMPTY = 'Mark cells with numbers to see them here.';

/** The names in the first column of the table. */
const places = (): string[] =>
  chartTable()
    .slice(1)
    .map(([name]) => name);

async function drawnTable(...args: Parameters<typeof showChart>): ReturnType<typeof showChart> {
  const shown = await drawnChart(...args);
  chartButton('Table')!.click();
  await settle();
  return shown;
}

describe('a chart and what changes in its grid (#891, D4)', () => {
  it('keeps the order of its rows when the grid is sorted', async () => {
    fakeClock();
    const { host } = await drawnTable();
    host.sort.set([{ columnId: 'sales', direction: 'desc' }]);
    await settle();
    await pass(1000);
    expect(places()).toEqual(['Bergen', 'Porto', 'Oslo']);
  });

  it('keeps its rows of another page, and its hidden columns', async () => {
    fakeClock();
    const { host } = await drawnTable((one) => one.pageSize.set(3));
    document.querySelector<HTMLElement>('[aria-label="Next page"]')!.click();
    host.visibility.set({ costs: false });
    await settle();
    await pass(1000);
    expect(chartTable()[0]).toEqual(['Name', 'Sales', 'Costs']);
    expect(places()).toEqual(['Bergen', 'Porto', 'Oslo']);
    expect(sentences()).toEqual([]);
  });

  it('keeps the closed groups that the filters leave', async () => {
    fakeClock();
    const { host } = await showChart((one) => {
      one.groupBy.set(['country']);
      one.openRowGroups.set({
        '[["country","Norway"]]': false,
        '[["country","Portugal"]]': false,
      });
      one.open.set(true);
    });
    await markCells([0, SALES], [1, SALES]);
    await pass(100);
    chartButton('Table')!.click();
    await settle();
    expect(chartTable().slice(1)).toEqual([
      ['Norway', '60'],
      ['Portugal', '70'],
    ]);
    host.quickFilter.set('Norway');
    await settle();
    await pass(1000);
    expect(chartTable().slice(1)).toEqual([['Norway', '60']]);
    expect(sentences()).toEqual(['1 of 2 rows is not in the grid now.']);
  });

  it('keeps a value that is no number any more as a blank', async () => {
    fakeClock();
    const { host } = await drawnTable();
    host.rows.set([{ ...SHOPS[0], sales: 'n/a' }, ...SHOPS.slice(1)]);
    await settle();
    await pass(1000);
    expect(chartTable()[0]).toEqual(['Name', 'Sales', 'Costs']);
    expect(chartTable()[1]).toEqual(['Bergen', 'n/a', '25']);
  });

  it('follows the signals of the app that a value reads', async () => {
    const rate = signal(1);
    fakeClock();
    await drawnTable((host) =>
      host.columns.set([
        ...SHOP_COLUMNS.slice(0, SALES),
        {
          id: 'sales',
          header: 'Sales',
          value: ({ sales }) => Number(sales) * rate(),
          type: 'number',
        },
        SHOP_COLUMNS[COSTS],
      ]),
    );
    expect(chartTable()[1][1]).toBe('40');
    rate.set(2);
    await settle();
    await pass(1000);
    expect(chartTable()[1][1]).toBe('80');
  });

  it('takes other cells while the values change all the time', async () => {
    const { host } = await drawnChart();
    fakeClock();
    await markCells([0, SALES], [1, SALES]);
    for (let tick = 1; tick <= 12; tick++) {
      host.rows.set([{ ...SHOPS[0], sales: tick }, ...SHOPS.slice(1)]);
      await settle();
      await pass(50);
    }
    expect(legend()).toEqual(['Sales']);
  });

  it('forgets its cells beside another grid, and takes those marked there', async () => {
    // First, as the page has only the last fixture.
    const other = TestBed.createComponent(ChartHost);
    await other.whenStable();
    const { host } = await drawnChart();
    fakeClock();
    host.target.set(other.componentInstance.grid());
    await settle();
    await pass(1000);
    expect(legend()).toEqual([]);
    expect(chartStatus()).toBe(EMPTY);
    host.target.set(undefined);
    await settle();
    await pass(1000);
    expect(legend()).toEqual(['Sales', 'Costs']);
  });
});

describe('a chart beside other grids (#891)', () => {
  it('has its item on a row number', async () => {
    await showChart((host) =>
      host.columns.set([{ id: 'number', header: 'Row', rowNumber: true }, ...SHOP_COLUMNS]),
    );
    await rightClick(gridElement().querySelector<HTMLElement>('.sizer .wj-grid-row-number')!);
    expect(menuLabels()).toContain(ITEM);
  });

  it('has its item on the cells of a footer, which is its group', async () => {
    await showChart((host) => {
      host.groupBy.set(['country']);
      host.footers.set(true);
    });
    await markCells([3, SALES], [3, COSTS]);
    await rightClick(cell(5, SALES));
    expect(menuLabels()).toContain(ITEM);
  });

  it('is one: a second one stays empty', async () => {
    fakeClock();
    const warn = vi.spyOn(console, 'warn').mockReturnValue();
    const { host } = await showChart();
    host.hasChart.set(false);
    await settle();
    host.hasChart.set(true);
    await settle();
    expect(warn).not.toHaveBeenCalled();
    host.hasChart.set(false);
    await settle();
    await chartBeside(host.grid());
    await markCells([0, SALES], [2, COSTS]);
    host.hasChart.set(true);
    await settle();
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      'wj-grid-chart: the grid has another wj-grid-chart, and this one is ignored; bind one per grid.',
    );
    host.open.set(true);
    await settle();
    await pass(1000);
    const [ignored, drawn] = document.querySelectorAll('wj-grid-chart');
    expect(ignored.querySelector('.legend')).toBeNull();
    expect(drawn.querySelector('.legend')).not.toBeNull();
  });

  it('keeps the columns of a year that is closed later', async () => {
    fakeClock();
    const { host } = await showPivot((one) =>
      one.pivot.set({ columns: ['year', 'quarter'], values: [{ columnId: 'hours' }] }),
    );
    await chartBeside(host.grid());
    await markCells([0, 1], [1, 2]);
    await pass(100);
    const drawn = [legendHeading(), legend(), drawingLabel()];
    expect(drawn[1]).toHaveLength(2);
    host.openColumnGroups.set({ 'pivot:[["year","2025"]]': false });
    await settle();
    await pass(1000);
    expect([legendHeading(), legend(), drawingLabel()]).toEqual(drawn);
  });

  it('leaves out the rows of a page of a server that is not loaded', async () => {
    fakeClock();
    let rows = SHIFTS.slice(0, 3);
    const remote = TestBed.runInInjectionContext(() =>
      wjGridRemoteRows<Shift>({ load: () => Promise.resolve({ rows, total: 7 }) }),
    );
    const { host } = await showPivot((one) => {
      one.pivot.set(null);
      one.hasPivot.set(false);
      one.groupBy.set([]);
      one.remote.set(remote);
    });
    await chartBeside(host.grid());
    await markCells([0, 4], [2, 4]);
    await pass(100);
    expect(drawingLabel()).toContain('3 places');
    rows = SHIFTS.slice(2, 5);
    remote.reload();
    await settle();
    await pass(1000);
    expect(sentences()).toEqual(['2 of 3 rows are not in the grid now.']);
  });

  it.each(['light', 'dark'])('has texts and marks that are seen, in %s', async (scheme) => {
    document.documentElement.style.colorScheme = scheme;
    onTestFinished(() => {
      document.documentElement.style.colorScheme = '';
    });
    await drawnChart();
    const [text, sales, costs] = ['svg text', '.mark.color-0', '.mark.color-1'].map(
      (selector) => getComputedStyle(chart().querySelector(selector)!).fill,
    );
    const back = behind(gridElement());
    expect(contrast(text, back)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(sales, back)).toBeGreaterThanOrEqual(3);
    expect(contrast(costs, back)).toBeGreaterThanOrEqual(3);
  });
});
