import { userEvent } from 'vitest/browser';
import {
  COSTS,
  SALES,
  chart,
  chartButton,
  chartGroup,
  chartStatus,
  drawnChart,
  markCells,
  pointAt,
  showChart,
  shops,
} from './testing/chart-host';
import { active, settle } from './testing/grid-dom';

/* "Save as picture" of `wj-grid-chart` (#891, D18). */

interface Saved {
  readonly name: string;
  readonly file: Blob;
}

/** The files that the page saves until the test ends, in place of the browser. */
function savedFiles(): readonly Saved[] {
  const saved: Saved[] = [];
  let file: Blob | null = null;
  vi.spyOn(URL, 'createObjectURL').mockImplementation((made) => {
    file = made as Blob;
    return 'blob:test';
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.push({ name: this.download, file: file! });
  });
  return saved;
}

async function save(saved: readonly Saved[]): Promise<Saved> {
  const { length } = saved;
  await userEvent.click(chartButton('Save as picture')!);
  await vi.waitFor(() => expect(saved.length).toBeGreaterThan(length));
  return saved.at(-1)!;
}

/** The colours of a picture, each as "r,g,b". */
async function pixelsOf(file: Blob): Promise<{ colours: Set<string>; bitmap: ImageBitmap }> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext('2d')!;
  context.drawImage(bitmap, 0, 0);
  const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
  const colours = new Set<string>();
  for (let at = 0; at < data.length; at += 4) {
    colours.add(data.slice(at, at + 3).join());
  }
  return { colours, bitmap };
}

const colourOf = (selector: string, property: 'fill' | 'stroke'): string =>
  getComputedStyle(chart().querySelector(selector)!)[property].replace(/[^\d,]/g, '');

const drawingSize = (): DOMRect => chart().querySelector('svg.drawing')!.getBoundingClientRect();

describe('the picture of a chart (#891, D18)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is a file with its colours, at twice the pixels', async () => {
    const saved = savedFiles();
    await drawnChart();
    const { name, file } = await save(saved);
    expect(name).toBe('chart.png');
    expect(file.type).toBe('image/png');
    const { colours, bitmap } = await pixelsOf(file);
    const { width, height } = drawingSize();
    // 1 rem at each side.
    expect(bitmap.width).toBe(2 * (width + 32));
    expect(bitmap.height).toBeGreaterThan(2 * height);
    expect(colours).toContain('255,255,255');
    expect(colours).toContain(colourOf('.legend .color-0', 'fill'));
    expect(colours).toContain(colourOf('.legend .color-1', 'fill'));
    expect(colours).toContain(colourOf('.grid', 'stroke'));
    expect(chartStatus()).toBe('');
  });

  it('has the name that the app gives', async () => {
    const saved = savedFiles();
    await drawnChart((host) => host.fileName.set('sales-2025'));
    expect((await save(saved)).name).toBe('sales-2025.png');
  });

  it.each(['lines', 'pie'] as const)('has the colours of a chart of %s', async (type) => {
    const saved = savedFiles();
    const { host } = await showChart((one) => one.type.set(type));
    await markCells([0, SALES], [3, type === 'pie' ? SALES : COSTS]);
    host.open.set(true);
    await settle();
    const { colours } = await pixelsOf((await save(saved)).file);
    expect(colours).toContain(colourOf('.legend .color-1', 'fill'));
  });

  it('is without the place that is pointed at', async () => {
    const saved = savedFiles();
    await drawnChart();
    const before = await pixelsOf((await save(saved)).file);
    await pointAt(0.2);
    const pointed = await pixelsOf((await save(saved)).file);
    expect(pointed.colours).toEqual(before.colours);
    expect(pointed.bitmap.height).toBe(before.bitmap.height);
  });

  it('has the bars that are scrolled out of sight', async () => {
    const saved = savedFiles();
    const { host } = await showChart((one) => {
      one.rows.set(shops(60));
      one.type.set('bars');
      one.chartHeight.set('16rem');
    });
    await markCells([0, SALES], [39, SALES]);
    host.open.set(true);
    await settle();
    const { bitmap } = await pixelsOf((await save(saved)).file);
    expect(drawingSize().height).toBeGreaterThan(600);
    expect(bitmap.height).toBeGreaterThan(2 * drawingSize().height);
  });

  it('is saved by nothing when the browser gives none, and the chart says so', async () => {
    const saved = savedFiles();
    const { host } = await drawnChart();
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((give) => give(null));
    await userEvent.click(chartButton('Save as picture')!);
    await vi.waitFor(() => expect(chartStatus()).toBe('The picture could not be made.'));
    expect(saved).toEqual([]);
    host.type.set('bars');
    await settle();
    expect(chartStatus()).toBe('');
  });

  it('leaves the focus in the chart when there is nothing to save any more', async () => {
    const { host } = await drawnChart();
    chartButton('Save as picture')!.focus();
    host.type.set('pie');
    await vi.waitFor(() => expect(active()).toBe(chartGroup()));
    expect(chartButton('Save as picture')).toBeUndefined();
  });

  it('cannot be saved from the table', async () => {
    await drawnChart();
    await userEvent.click(chartButton('Table')!);
    await settle();
    expect(chartButton('Save as picture')).toBeUndefined();
  });
});
