import { userEvent } from 'vitest/browser';
import {
  SHOPS,
  SHOP_COLUMNS,
  chart,
  chartButton,
  chartGroup,
  drawnChart,
  legend,
  legendHeading,
  legendValues,
  pointAt,
} from './testing/chart-host';
import { settle } from './testing/grid-dom';

/* The values of the place that is pointed at, in the legend of `wj-grid-chart` (#891, D13). */

const band = (): Element | null => chart().querySelector('.band');

async function leave(): Promise<void> {
  chartGroup()!.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
  await settle();
}

/** A tap or a click on a part of the width of the drawing. */
async function tap(x: number): Promise<void> {
  const svg = chart().querySelector('svg.drawing')!;
  const { width, height } = svg.getBoundingClientRect();
  await userEvent.click(svg, { position: { x: x * width, y: height / 2 } });
  await settle();
}

describe('the values of a chart (#891, D13)', () => {
  it('are those of the place under the pointer, until it leaves the chart', async () => {
    await drawnChart();
    expect(legendHeading()).toBe('');
    expect(legendValues()).toEqual(['', '']);
    expect(band()).toBeNull();

    await pointAt(0.2);
    expect(legendHeading()).toBe('Bergen');
    expect(legendValues()).toEqual(['40', '25']);
    expect(band()).not.toBeNull();

    await pointAt(0.9);
    expect(legendHeading()).toBe('Oslo');
    expect(legendValues()).toEqual(['20', '']);

    // Over the axis there is no other place.
    await pointAt(0.001);
    expect(legendHeading()).toBe('Oslo');

    await leave();
    expect(legendHeading()).toBe('');
    expect(band()).toBeNull();
  });

  it.each(['Bergen', 'The shop of the old harbour '.repeat(8)])(
    'move nothing: %s',
    async (city) => {
      await drawnChart((one) => one.rows.set([{ ...SHOPS[0], city }, ...SHOPS.slice(1)]));
      const top = (): number => chart().querySelector('svg.drawing')!.getBoundingClientRect().top;
      const before = top();
      await pointAt(0.2);
      expect(legendHeading()).toBe(city.trim());
      expect(top()).toBe(before);
    },
  );

  it('stay after a tap, until another', async () => {
    await drawnChart();
    await tap(0.2);
    await leave();
    expect(legendHeading()).toBe('Bergen');
    await pointAt(0.9);
    expect(legendHeading()).toBe('Oslo');
    await leave();
    expect(legendHeading()).toBe('Bergen');
    await tap(0.9);
    await leave();
    expect(legendHeading()).toBe('Oslo');
  });

  it('stay with their place when one before it leaves, and go with it', async () => {
    const { host } = await drawnChart();
    await tap(0.9);
    await leave();
    host.rows.set(SHOPS.slice(1));
    await vi.waitFor(() => expect(legendValues()).toEqual(['20', '']));
    expect(legendHeading()).toBe('Oslo');
    host.rows.set(SHOPS.slice(0, 2));
    await vi.waitFor(() => expect(legendHeading()).toBe(''));
  });

  it('are not back with a place that was gone while the table was there', async () => {
    const { host } = await drawnChart();
    await tap(0.9);
    await leave();
    const table = chartButton('Table')!;
    await userEvent.click(table);
    host.rows.set(SHOPS.slice(0, 2));
    await vi.waitFor(() => expect(chart().querySelectorAll('tbody tr')).toHaveLength(2));
    host.rows.set(SHOPS);
    await vi.waitFor(() => expect(chart().querySelectorAll('tbody tr')).toHaveLength(3));
    await userEvent.click(table);
    await settle();
    expect(legend()).toEqual(['Sales', 'Costs']);
    expect(legendHeading()).toBe('');
  });

  it('leave the drawing where it is when a name has a line break', async () => {
    const { host } = await drawnChart();
    host.rows.set(SHOPS.map((shop) => ({ ...shop, city: `${shop.city}\nTown` })));
    const topOf = () => chart().querySelector('[role=img]')!.getBoundingClientRect().top;
    const before = topOf();
    await vi.waitFor(async () => {
      await pointAt(0.2);
      expect(legendHeading()).toContain('Town');
    });
    expect(topOf()).toBe(before);
  });

  it('have the name of their place in sight after a long one that all share', async () => {
    const header = 'The shops of the old harbour '.repeat(6).trim();
    await drawnChart((host) => {
      host.columnGroups.set([{ id: 'all', header }]);
      host.columns.set(
        SHOP_COLUMNS.map((column) =>
          column.type === 'number' ? { ...column, columnGroup: 'all' } : column,
        ),
      );
    });
    expect(legendHeading()).toBe(header);
    await pointAt(0.2);
    expect(legendHeading()).toBe(`${header}, Bergen`);
    const heading = chart().querySelector('.heading')!.getBoundingClientRect();
    const name = chart().querySelector('.heading .own')!.getBoundingClientRect();
    expect(name.width).toBeGreaterThan(0);
    expect(name.right).toBeLessThanOrEqual(heading.right + 0.5);
  });

  it('are of the rows too when these are the series', async () => {
    await drawnChart();
    await tap(0.2);
    await userEvent.click(chartButton('Swap rows and columns')!);
    await leave();
    expect(legendHeading()).toBe('');
    await pointAt(0.9);
    expect(legendHeading()).toBe('Costs');
    expect(legend()).toEqual(['Bergen', 'Porto', 'Oslo']);
    expect(legendValues()).toEqual(['25', '30', '']);
  });

  it('are found from top to bottom in bars, and from the right when one reads from there', async () => {
    const { host } = await drawnChart((one) => one.type.set('bars'));
    await pointAt(0.5, 0.1);
    expect(legendHeading()).toBe('Bergen');
    host.type.set('columns');
    document.documentElement.dir = 'rtl';
    onTestFinished(() => document.documentElement.removeAttribute('dir'));
    await vi.waitFor(async () => {
      await pointAt(0.1);
      expect(legendHeading()).toBe('Oslo');
    });
  });
});
