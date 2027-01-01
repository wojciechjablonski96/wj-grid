import type { WjGridChartType } from '@wojciechjablonski/grid-angular';
import { server, userEvent } from 'vitest/browser';
import {
  SALES,
  chart,
  chartButton,
  drawnChart,
  markCells,
  pointAt,
  showChart,
} from './testing/chart-host';
import { forceColors, systemColor } from './testing/forced-colors';
import { active, settle } from './testing/grid-dom';

/* The chart in forced colours (#891, D12): its edges and its texts have the colours of the system. */

const all = (selector: string): readonly Element[] => [...chart().querySelectorAll(selector)];

/** The colours that these elements have, each once. */
const colorsOf = (selector: string, property: 'fill' | 'stroke' | 'color'): readonly string[] => [
  ...new Set(all(selector).map((element) => getComputedStyle(element)[property])),
];

/** The commands of the first marker in a path, without its numbers: the shape, wherever it is. */
const shapeOf = (mark: Element): string =>
  mark
    .getAttribute('d')!
    .replace(/[^a-z]/gi, '')
    .slice(1)
    .split('M')[0];

// Only Chromium lets a test ask for forced colours.
describe.skipIf(server.browser !== 'chromium')('a chart in forced colours', () => {
  // The dark ones: a text that no style colours is black, as the texts of the light ones are.
  beforeEach(() => forceColors('dark'));

  const everyEdgeAndText = (): void => {
    const text = systemColor('CanvasText');
    expect(all('svg.drawing .mark').length).toBeGreaterThan(1);
    expect(colorsOf('svg.drawing .mark', 'stroke')).toEqual([text]);
    expect(colorsOf('.legend .mark', 'stroke')).toEqual([text]);
    expect(colorsOf('svg.drawing text', 'fill')).toEqual([text]);
    expect(colorsOf('.legend .value', 'color')).toEqual([text]);
  };

  it.each<WjGridChartType>(['columns', 'bars', 'lines'])(
    'has an edge around each mark, and texts that can be read: %s',
    async (type) => {
      await drawnChart((host) => host.type.set(type));
      everyEdgeAndText();
    },
  );

  it('has an edge around each part of a pie, and texts that can be read', async () => {
    const { host } = await showChart((one) => one.type.set('pie'));
    await markCells([0, SALES], [2, SALES]);
    host.open.set(true);
    await settle();
    everyEdgeAndText();
  });

  it('keeps the series apart by the shape of their marks', async () => {
    await drawnChart((host) => host.type.set('lines'));
    const shapes = all('svg.drawing .mark.fill').map(shapeOf);
    expect(new Set(shapes).size).toBe(2);
    expect(all('.legend .mark').map(shapeOf)).toEqual(shapes);
  });

  it('has a frame around the place that is pointed at', async () => {
    await drawnChart();
    await pointAt(0.5);
    const { fill, stroke } = getComputedStyle(chart().querySelector('.band')!);
    expect(fill).toBe('none');
    expect(stroke).toBe(systemColor('Highlight'));
  });

  it('shows the focus in the colour of the system', async () => {
    await drawnChart();
    await userEvent.click(chartButton('Table')!);
    await userEvent.tab();
    const button = active() as HTMLElement;
    expect(chart().contains(button)).toBe(true);
    expect(button.matches(':focus-visible')).toBe(true);
    expect(getComputedStyle(button).outlineColor).toBe(systemColor('Highlight'));
  });
});
