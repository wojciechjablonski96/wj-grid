import { userEvent } from 'vitest/browser';
import { WJ_GRID_CHART_IT } from '../core/i18n/chart-texts';
import { menuLabels, rightClick } from './testing/cell-menu';
import {
  CITY,
  COSTS,
  COUNTRY,
  SALES,
  SHOPS,
  SHOP_COLUMNS,
  type Shop,
  chart,
  chartButton,
  chartGroup,
  chartStatus,
  chartTable,
  drawingLabel,
  drawnChart,
  fakeClock,
  legend,
  markCells,
  pass,
  sentences,
  showChart,
} from './testing/chart-host';
import { active, cell, item, press, settle } from './testing/grid-dom';

/* `wj-grid-chart` beside a grid (#891); what it reads of the grid is in grid-chart.spec.ts. */

const ITEM = 'Chart of these cells';
const EMPTY = 'Mark cells with numbers to see them here.';

function shops(count: number): readonly Shop[] {
  return Array.from({ length: count }, (_, at) => ({
    id: at + 1,
    city: `City ${at + 1}`,
    country: 'Norway',
    sales: at + 1,
    costs: 1,
  }));
}

describe('the item of a chart in the menu of cells (#891, D3)', () => {
  it('is there with two cells or more', async () => {
    await showChart();
    await markCells([0, SALES], [1, SALES]);
    await rightClick(cell(2, SALES));
    expect(menuLabels()).toContain(ITEM);
  });

  it('is not there with one cell, nor away from the mark', async () => {
    await showChart();
    await markCells([0, SALES], [1, SALES]);
    await rightClick(cell(4, SALES));
    expect(menuLabels()).not.toContain(ITEM);
  });

  it('is not there without a chart', async () => {
    await showChart((host) => host.hasChart.set(false));
    await markCells([0, SALES], [1, SALES]);
    await rightClick(cell(2, SALES));
    expect(menuLabels()).not.toContain(ITEM);
  });

  it('opens the chart with the marked cells, and gives it the focus', async () => {
    const { host } = await showChart();
    await markCells([0, SALES], [2, COSTS]);
    await rightClick(cell(2, SALES));
    await userEvent.click(item(ITEM));
    await settle();
    expect(host.open()).toBe(true);
    expect(active()).toBe(chartGroup());
    expect(drawingLabel()).toBe(
      'Columns: Sales, Costs. 3 places, from Bergen to Oslo. The table has the values.',
    );
  });

  it('takes the focus to a chart that is open', async () => {
    const { host } = await showChart((one) => one.open.set(true));
    await markCells([0, SALES], [2, COSTS]);
    await rightClick(cell(2, SALES));
    await userEvent.click(item(ITEM));
    await settle();
    expect(host.open()).toBe(true);
    expect(active()).toBe(chartGroup());
  });
});

describe('opening and closing a chart (#891, D3)', () => {
  it('is nothing on the page while it is closed', async () => {
    await showChart();
    expect(getComputedStyle(chart()).display).toBe('none');
    expect(chartGroup()).toBeNull();
  });

  it('leaves the focus when the app opens it', async () => {
    await drawnChart();
    expect(chart().contains(active())).toBe(false);
    expect(drawingLabel()).not.toBeNull();
  });

  it.each([
    ['Escape', () => press('{Escape}')],
    ['its button', () => userEvent.click(chartButton('Close')!)],
  ])('gives the focus back to the cell by %s', async (_, close) => {
    const { host } = await drawnChart();
    chartGroup()!.focus();
    await close();
    await settle();
    expect(host.open()).toBe(false);
    expect(active()).toBe(cell(4, COSTS));
  });

  it('gives it back when the app closes it too, and only if it had it', async () => {
    const { host } = await drawnChart();
    chartGroup()!.focus();
    host.open.set(false);
    await settle();
    expect(active()).toBe(cell(4, COSTS));

    host.open.set(true);
    await settle();
    active().blur();
    host.open.set(false);
    await settle();
    expect(active()).toBe(document.body);
  });

  it('keeps Escape from what is around it', async () => {
    await drawnChart();
    const around = vi.fn();
    document.body.addEventListener('keydown', around);
    onTestFinished(() => document.body.removeEventListener('keydown', around));
    chartGroup()!.focus();
    await press('{Escape}');
    expect(around).not.toHaveBeenCalled();
  });

  it('has a name, which the app may give', async () => {
    const { host } = await drawnChart();
    const name = (): string | undefined =>
      document.getElementById(chartGroup()!.getAttribute('aria-labelledby')!)?.textContent.trim();
    expect(name()).toBe('Chart of the marked cells');
    host.label.set('Sales of the year');
    await settle();
    expect(name()).toBe('Sales of the year');
  });
});

describe('the cells of a chart (#891, D4)', () => {
  it('are those marked while it is open, once the mark rests', async () => {
    await drawnChart();
    fakeClock();
    await markCells([0, SALES], [1, SALES]);
    await pass(99);
    expect(legend()).toEqual(['Sales', 'Costs']);
    await pass(1);
    expect(legend()).toEqual(['Sales']);
  });

  it('stay when the mark goes, and go when it closes', async () => {
    const { host } = await drawnChart();
    cell(2, CITY).focus();
    await press('{ArrowDown}');
    expect(legend()).toEqual(['Sales', 'Costs']);

    host.open.set(false);
    await settle();
    host.open.set(true);
    await settle();
    expect(legend()).toEqual([]);
    expect(chartStatus()).toBe(EMPTY);
  });

  it('follow an edit, 100 ms after it and twice a second at most', async () => {
    fakeClock();
    const { host } = await drawnChart();
    await userEvent.click(chartButton('Table')!);
    await pass(1000);
    const sell = async (sales: number): Promise<void> => {
      host.rows.update(([first, ...rest]) => [{ ...first, sales }, ...rest]);
      await settle();
    };
    await sell(41);
    await pass(99);
    expect(chartTable()[1]).toEqual(['Bergen', '40', '25']);
    await pass(1);
    expect(chartTable()[1]).toEqual(['Bergen', '41', '25']);

    await sell(42);
    await pass(300);
    await sell(43);
    await pass(199);
    expect(chartTable()[1][1]).toBe('41');
    await pass(1);
    expect(chartTable()[1][1]).toBe('43');
  });

  it('leave with their rows, and come back with them', async () => {
    fakeClock();
    const { host } = await drawnChart();
    host.quickFilter.set('Norway');
    await settle();
    await pass(1000);
    expect(drawingLabel()).toContain('2 places, from Bergen to Oslo');
    expect(sentences()).toEqual(['1 of 3 rows is not in the grid now.']);
    host.quickFilter.set('nowhere');
    await settle();
    await pass(1000);
    expect(chartStatus()).toBe(EMPTY);
    host.quickFilter.set('');
    await settle();
    await pass(1000);
    expect(drawingLabel()).toContain('3 places, from Bergen to Oslo');
    expect(chartStatus()).toBe('');
  });

  it('leave with their column', async () => {
    fakeClock();
    const { host } = await drawnChart();
    host.columns.set(SHOP_COLUMNS.filter(({ id }) => id !== 'costs'));
    await settle();
    await pass(1000);
    expect(legend()).toEqual(['Sales']);
    expect(sentences()).toEqual(['1 of 2 columns is not in the grid now.']);
  });

  it('go with the grid they are of', async () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue();
    const { host } = await drawnChart();
    host.target.set({});
    await settle();
    expect(host.open()).toBe(true);
    expect(chartStatus()).toBe('');
    expect(legend()).toEqual([]);
    expect(warn).toHaveBeenCalledWith(
      'wj-grid-chart: `for` is not a wj-grid; bind it with a template reference.',
    );
  });
});

describe('the drawing of a chart (#891, D11 to D17)', () => {
  it('has the kind that is chosen', async () => {
    const { host } = await drawnChart();
    await userEvent.selectOptions(chart().querySelector('select')!, 'Bars');
    await settle();
    expect(host.type()).toBe('bars');
    expect(drawingLabel()).toMatch(/^Bars: /);
  });

  it('has a path for each series, in its colour, as in the legend', async () => {
    await drawnChart();
    const colours = (selector: string, property: 'fill' | 'backgroundColor'): string[] =>
      [...chart().querySelectorAll(selector)].map((one) => getComputedStyle(one)[property]);
    const marks = colours('svg .mark', 'fill');
    expect(new Set(marks).size).toBe(2);
    expect(colours('.legend .swatch', 'backgroundColor')).toEqual(marks);
  });

  it('swaps the rows and the columns, until others are marked', async () => {
    await drawnChart();
    await userEvent.click(chartButton('Swap rows and columns')!);
    await settle();
    expect(legend()).toEqual(['Bergen', 'Porto', 'Oslo']);
    fakeClock();
    await markCells([0, SALES], [3, COSTS]);
    await pass(100);
    expect(legend()).toEqual(['Sales', 'Costs']);
  });

  it('shows the table in its place', async () => {
    await drawnChart();
    const button = chartButton('Table')!;
    expect(button.getAttribute('aria-pressed')).toBe('false');
    await userEvent.click(button);
    await settle();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(chartTable()).toEqual([
      ['Name', 'Sales', 'Costs'],
      ['Bergen', '40', '25'],
      ['Porto', '60', '30'],
      ['Oslo', '20', ''],
    ]);
    expect(drawingLabel()).toBeNull();
    expect(chart().querySelector('select')).toBeNull();
  });

  it('says what the names share before the legend', async () => {
    await drawnChart((host) => {
      host.columnGroups.set([{ id: 'year', header: '2025' }]);
      host.columns.set(
        SHOP_COLUMNS.map((column) =>
          column.type === 'number' ? { ...column, columnGroup: 'year' } : column,
        ),
      );
    });
    expect(chart().querySelector('.shared')?.textContent.trim()).toBe('2025');
    expect(legend()).toEqual(['Sales', 'Costs']);
    expect(drawingLabel()).toMatch(/^2025\. Columns: Sales, Costs\./);
  });

  it('says how many places and series do not fit', async () => {
    const { host } = await showChart((one) => {
      one.rows.set(shops(100));
      one.type.set('bars');
      one.open.set(true);
    });
    fakeClock();
    await markCells([0, SALES], [59, SALES]);
    await pass(100);
    expect(sentences()).toEqual(['The first 50 of 60 are shown.']);
    await markCells([52, SALES], [59, COSTS]);
    await pass(100);
    await userEvent.click(chartButton('Swap rows and columns')!);
    await pass(100);
    expect(legend()).toHaveLength(6);
    expect(sentences()).toEqual(['6 of 8 series are shown.']);
    expect(host.open()).toBe(true);
  });

  it('scrolls the bars that need more height, by the keyboard too', async () => {
    const { host } = await showChart((one) => one.rows.set(shops(60)));
    await markCells([0, SALES], [49, SALES]);
    host.open.set(true);
    await settle();
    expect(chart().querySelector('[tabindex="0"]')).toBeNull();
    host.type.set('bars');
    await settle();
    const box = chart().querySelector<HTMLElement>('[tabindex="0"]')!;
    expect(box.getAttribute('role')).toBe('group');
    expect(box.getAttribute('aria-label')).toBe('Drawing');
    expect(box.scrollHeight).toBeGreaterThan(box.clientHeight);
    expect(box.scrollWidth).toBe(box.clientWidth);
  });

  it('is 20 rem high, or as high as the app leaves it', async () => {
    const { host } = await drawnChart();
    const height = (): number => chart().querySelector('svg[role="img"]')!.clientHeight;
    expect(height()).toBe(320);
    host.chartHeight.set('50rem');
    await settle();
    expect(height()).toBeGreaterThan(400);
    expect(chart().scrollHeight).toBeLessThanOrEqual(800);
  });

  it('gives the focus to the chart when the control that has it goes', async () => {
    fakeClock();
    const { host } = await drawnChart();
    chartButton('Table')!.focus();
    host.rows.set([]);
    await settle();
    await pass(1000);
    expect(chartStatus()).toBe(EMPTY);
    expect(active()).toBe(chartGroup());
  });

  it('leaves out totals, and says so', async () => {
    await drawnChart((host) => {
      host.groupBy.set(['country']);
      host.rows.set(SHOPS);
    });
    expect(sentences()).toContain('Totals are left out, as their parts are here.');
  });

  it('has no series in a column of texts', async () => {
    const { host } = await showChart();
    await markCells([0, CITY], [2, COUNTRY]);
    host.open.set(true);
    await settle();
    expect(chartStatus()).toBe(EMPTY);
    expect(chartButton('Table')).toBeUndefined();
    expect(chartButton('Close')).toBeDefined();
  });

  it('has the words of the app', async () => {
    const { host } = await drawnChart();
    host.texts.set(WJ_GRID_CHART_IT);
    await settle();
    expect(drawingLabel()).toBe(
      'Colonne: Sales, Costs. 3 posizioni, da Bergen a Oslo. I valori sono nella tabella.',
    );
  });
});
