import { userEvent } from 'vitest/browser';
import { WJ_GRID_CHART_IT } from '@wojciechjablonski/grid-angular';
import {
  CITY,
  SALES,
  SHOPS,
  SHOP_COLUMNS,
  chart,
  chartButton,
  chartStatus,
  chartTable,
  drawingLabel,
  drawnChart,
  legend,
  legendHeading,
  legendValues,
  markCells,
  sentences,
  showChart,
  shops,
} from './testing/chart-host';
import { settle } from './testing/grid-dom';

/* Lines and the pie of `wj-grid-chart` (#891, D9); its other kinds are in chart.spec.ts. */

const marks = (paint: string): string[] =>
  [...chart().querySelectorAll(`svg.drawing .${paint}`)].map((mark) => mark.getAttribute('d')!);

/** The pie of the sales of these shops. */
async function pieOf(rows = SHOPS): ReturnType<typeof showChart> {
  const shown = await showChart((host) => {
    host.rows.set(rows);
    host.type.set('pie');
  });
  await markCells([0, SALES], [rows.length - 1, SALES]);
  shown.host.open.set(true);
  await settle();
  return shown;
}

describe('the lines of a chart (#891, D9 and D12)', () => {
  it('are one for each series, with markers as in the legend', async () => {
    await drawnChart((host) => host.type.set('lines'));
    expect(drawingLabel()).toMatch(/^Lines: Sales, Costs\. 3 places, from Bergen to Oslo/);
    expect(marks('line')).toHaveLength(2);
    const colours = (selector: string): string[] =>
      [...chart().querySelectorAll(selector)].map((mark) => getComputedStyle(mark).fill);
    expect(new Set(colours('.legend path')).size).toBe(2);
    expect(colours('.legend path')).toEqual(colours('svg.drawing .fill'));
    const shapes = [...chart().querySelectorAll('.legend path')].map((one) =>
      one.getAttribute('d'),
    );
    expect(new Set(shapes).size).toBe(2);
  });

  it('are not filled', async () => {
    await drawnChart((host) => host.type.set('lines'));
    const { fill, stroke } = getComputedStyle(chart().querySelector('svg.drawing .line')!);
    expect(fill).toBe('none');
    expect(stroke).not.toBe('none');
  });
});

describe('the pie of a chart (#891, D9)', () => {
  it('has a part for each place, with its value and its percentage in the legend', async () => {
    await pieOf([
      { ...SHOPS[0], sales: 30 },
      { ...SHOPS[1], sales: 10 },
      { ...SHOPS[2], sales: null },
    ]);
    expect(drawingLabel()).toMatch(/^Pie: Sales\. 3 places, from Bergen to Oslo/);
    expect(marks('slice')).toHaveLength(2);
    expect(legendHeading()).toBe('Sales');
    expect(legend()).toEqual(['Bergen', 'Porto']);
    expect(legendValues()).toEqual(['30 (75%)', '10 (25%)']);
    expect(sentences()).toEqual([]);
  });

  it('has the largest and the others, and says that none is missing', async () => {
    await pieOf(shops(8));
    expect(legend()).toEqual(['City 4', 'City 5', 'City 6', 'City 7', 'City 8', 'Other']);
    expect(legendValues().at(-1)).toBe('6 (16.7%)');
    expect(sentences()).toEqual([]);
  });

  it('is chosen in the list of the kinds', async () => {
    const { host } = await drawnChart();
    const kinds = [...chart().querySelectorAll('option')].map((one) => one.textContent!.trim());
    expect(kinds).toEqual(['Columns', 'Bars', 'Lines', 'Pie']);
    await userEvent.selectOptions(chart().querySelector('select')!, 'Pie');
    expect(host.type()).toBe('pie');
  });
});

describe('a pie that cannot be drawn (#891, D9)', () => {
  it('says why in its place, and the other ways to read the cells stay', async () => {
    const { host } = await drawnChart((one) => one.type.set('pie'));
    expect(chartStatus()).toBe('A pie shows one series, and there are 2.');
    expect(drawingLabel()).toBeNull();
    expect(legend()).toEqual([]);
    expect(chartButton('Save as picture')).toBeUndefined();
    await userEvent.click(chartButton('Table')!);
    await settle();
    expect(chartStatus()).toBe('');
    expect(chartTable()).toHaveLength(4);
    await userEvent.click(chartButton('Table')!);
    host.type.set('columns');
    await settle();
    expect(chartStatus()).toBe('');
    expect(legend()).toEqual(['Sales', 'Costs']);
  });

  it.each([
    ['a negative number', [5, -1], 'A pie cannot show negative numbers.'],
    ['only zeros', [0, 0], 'A pie needs a number over zero.'],
  ])('for %s', async (_, sales, reason) => {
    await pieOf(sales.map((one, index) => ({ ...SHOPS[index], sales: one })));
    expect(chartStatus()).toBe(reason);
  });

  it('for a wrong formula', async () => {
    const { host } = await showChart((one) => {
      one.hasFormulas.set(true);
      one.type.set('pie');
      one.columns.set([
        ...SHOP_COLUMNS.slice(0, SALES),
        { ...SHOP_COLUMNS[SALES], editable: true, formulas: true },
      ]);
      one.rows.set([{ ...SHOPS[0], sales: '=[costs]"99"' }, SHOPS[1]]);
    });
    await markCells([0, SALES], [1, SALES]);
    host.open.set(true);
    await settle();
    expect(chartStatus()).toBe('A pie needs every value, and a formula is wrong.');
  });

  it('in Italian too', async () => {
    await drawnChart((host) => {
      host.type.set('pie');
      host.texts.set(WJ_GRID_CHART_IT);
    });
    expect(chartStatus()).toBe('Una torta mostra una sola serie, e qui sono 2.');
  });

  it('is drawn once the reason is gone', async () => {
    await drawnChart((host) => host.type.set('pie'));
    await markCells([0, CITY], [3, SALES]);
    await vi.waitFor(() => expect(drawingLabel()).toMatch(/^Pie: Sales/));
    expect(chartStatus()).toBe('');
  });
});
