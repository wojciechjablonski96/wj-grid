import { userEvent } from 'vitest/browser';
import {
  COSTS,
  SALES,
  chart,
  chartButton,
  chartGroup,
  chartStatus,
  drawnChart,
  legendHeading,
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
  // The browser makes the file when it has time, and a busy one needs more than a second.
  await vi.waitFor(() => expect(saved.length).toBeGreaterThan(length), { timeout: 5_000 });
  return saved.at(-1)!;
}

interface Pixels {
  readonly bitmap: ImageBitmap;
  /** Each as "r,g,b": those of the title and the legend, and those of the drawing under them. */
  readonly ofWords: ReadonlySet<string>;
  readonly ofDrawing: ReadonlySet<string>;
}

async function pixelsOf(file: Blob): Promise<Pixels> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext('2d')!;
  context.drawImage(bitmap, 0, 0);
  // The drawing is the last part, with 1 rem under it.
  const drawingTop = Math.round(bitmap.height - 2 * (drawingSize().height + 16));
  return {
    bitmap,
    ofWords: coloursOf(context.getImageData(0, 0, bitmap.width, drawingTop)),
    ofDrawing: coloursOf(
      context.getImageData(0, drawingTop, bitmap.width, bitmap.height - drawingTop),
    ),
  };
}

function coloursOf({ data }: ImageData): ReadonlySet<string> {
  const colours = new Set<string>();
  for (let at = 0; at < data.length; at += 4) {
    colours.add(data.slice(at, at + 3).join());
  }
  return colours;
}

const colourOf = (selector: string, property: 'fill' | 'stroke' | 'color'): string =>
  paintedAs(getComputedStyle(chart().querySelector(selector)!)[property]);

/** As a canvas paints it on the white of the chart: some colours let it through. */
function paintedAs(color: string): string {
  const context = document.createElement('canvas').getContext('2d')!;
  context.fillStyle = 'white';
  context.fillRect(0, 0, 1, 1);
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  return context.getImageData(0, 0, 1, 1).data.slice(0, 3).join();
}

const drawingSize = (): DOMRect => chart().querySelector('svg.drawing')!.getBoundingClientRect();

describe('the picture of a chart (#891, D18)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is a file with its colours, at twice the pixels', async () => {
    const saved = savedFiles();
    await drawnChart();
    const { name, file } = await save(saved);
    expect(name).toBe('chart.png');
    expect(file.type).toBe('image/png');
    const { ofWords, ofDrawing, bitmap } = await pixelsOf(file);
    const { width, height } = drawingSize();
    // 1 rem at each side.
    expect(bitmap.width).toBe(2 * (width + 32));
    expect(bitmap.height).toBeGreaterThan(2 * height);
    for (const colours of [ofWords, ofDrawing]) {
      expect(colours).toContain('255,255,255');
      expect(colours).toContain(colourOf('.legend .color-0', 'fill'));
      expect(colours).toContain(colourOf('.legend .color-1', 'fill'));
      expect(colours).toContain(colourOf('.name', 'color'));
    }
    expect(ofDrawing).toContain(colourOf('.grid', 'stroke'));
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
    const { ofWords, ofDrawing } = await pixelsOf((await save(saved)).file);
    expect(ofWords).toContain(colourOf('.legend .color-1', 'fill'));
    expect(ofDrawing).toContain(colourOf('.legend .color-1', 'fill'));
  });

  it('has the values of a pie in their own colour', async () => {
    const saved = savedFiles();
    const { host } = await showChart((one) => one.type.set('pie'));
    await markCells([0, SALES], [3, SALES]);
    host.open.set(true);
    await settle();
    const { ofWords } = await pixelsOf((await save(saved)).file);
    expect(ofWords).toContain(colourOf('.value', 'color'));
  });

  it('is without the place that is pointed at', async () => {
    const saved = savedFiles();
    await drawnChart();
    const before = await pixelsOf((await save(saved)).file);
    await pointAt(0.2);
    expect(legendHeading()).toBe('Bergen');
    const pointed = await pixelsOf((await save(saved)).file);
    expect(pointed.ofWords).toEqual(before.ofWords);
    expect(pointed.ofDrawing).toEqual(before.ofDrawing);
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

  it('says so too when the browser refuses', async () => {
    await drawnChart();
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(() => {
      throw new DOMException('no', 'SecurityError');
    });
    await userEvent.click(chartButton('Save as picture')!);
    await vi.waitFor(() => expect(chartStatus()).toBe('The picture could not be made.'));
  });

  it('says nothing of a picture that failed once another kind is there', async () => {
    const { host } = await drawnChart();
    const answers: BlobCallback[] = [];
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((give) => {
      answers.push(give);
    });
    await userEvent.click(chartButton('Save as picture')!);
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    host.type.set('bars');
    await settle();
    answers[0](null);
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
