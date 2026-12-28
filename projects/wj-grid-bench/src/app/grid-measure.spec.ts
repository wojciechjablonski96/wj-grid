import {
  Component,
  ElementRef,
  Injector,
  afterEveryRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { GridMeasure } from './grid-measure';

const measure = (): GridMeasure => TestBed.inject(GridMeasure);

/** Time enough for four frames, on a busy machine too: 200 ms once gave only one. */
const FOUR_FRAMES_MS = 1000;

// The elements are not laid out: each reports the box it is given.
const placed = (element: HTMLElement, rect: DOMRect): HTMLElement => {
  element.getBoundingClientRect = () => rect;
  return element;
};
/** A grid row of cells `c0`, `c1`… side by side, with the given widths; `null` skips a cell. */
const gridRow = (isHeader: boolean, widths: (number | null)[]): HTMLElement => {
  const element = placed(document.createElement('div'), new DOMRect(0, 0, 300, 10));
  element.setAttribute('role', 'row');
  element.className = isHeader ? 'row header' : 'row';
  let left = 0;
  widths.forEach((width, j) => {
    if (width === null) {
      return;
    }
    const cell = placed(document.createElement('div'), new DOMRect(left, 0, width, 10));
    cell.setAttribute('data-wj-grid-cell', '');
    cell.dataset['col'] = `c${j}`;
    element.append(cell);
    left += width;
  });
  return element;
};
/** A grid host: the header rows, then the data rows in the scrolled `.sizer` rowgroup. */
const gridHost = (...rows: HTMLElement[]): HTMLElement => {
  const host = document.createElement('div');
  const sizer = document.createElement('div');
  sizer.className = 'sizer';
  for (const row of rows) {
    (row.classList.contains('header') ? host : sizer).append(row);
  }
  host.append(sizer);
  document.body.append(host);
  return host;
};

/** A scroller with content `scrollWidth` wide in a `clientWidth` box, recording `scrollLeft`. */
const sidewaysScroller = (direction: 'ltr' | 'rtl'): { el: HTMLElement; positions: number[] } => {
  const el = document.createElement('div');
  el.style.direction = direction;
  const positions: number[] = [];
  let scrollLeft = 0;
  Object.defineProperty(el, 'scrollWidth', { value: 150 });
  Object.defineProperty(el, 'clientWidth', { value: 50 });
  Object.defineProperty(el, 'scrollLeft', {
    get: () => scrollLeft,
    set: (value: number) => {
      scrollLeft = value;
      positions.push(value);
    },
  });
  document.body.append(el);
  return { el, positions };
};

describe('GridMeasure', () => {
  it('generates the requested rows and columns, with unique ids and one value per column', () => {
    const { rows, columns } = measure().generate(100, 6);

    expect(rows.length).toBe(100);
    expect(new Set(rows.map((r) => r.id)).size).toBe(100);
    expect(rows.every((r) => r.cells.length === 6)).toBe(true);
    expect(columns.map((c) => c.type)).toEqual([
      'text',
      'number',
      'date',
      'boolean',
      'text',
      'number',
    ]);
    expect(columns[3].value?.(rows[0])).toBe(rows[0].cells[3]);
    expect(columns.every((c) => c.sortable)).toBe(true);
  });

  it('hides columns 2 to 9 below 50 rem, for the #259 measurement', () => {
    const { columns } = measure().generate(1, 30);

    const hiding = columns.filter((c) => c.hideBelow === 50).map((c) => c.id);
    expect(hiding).toEqual(['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8']);
  });

  it('sizes the flexible set with flex, limits, a fixed width and a pinned first column (#264)', () => {
    const { columns } = measure().generate(1, 6, 'flexible');

    expect(columns[0]).toEqual(expect.objectContaining({ width: 12, pinned: 'start' }));
    expect(columns.slice(1).map((c) => [c.flex, c.minWidth, c.maxWidth, c.width])).toEqual([
      [undefined, undefined, undefined, undefined],
      [undefined, 12, undefined, undefined],
      [undefined, undefined, 10, undefined],
      [undefined, undefined, undefined, 8],
      [2, undefined, undefined, undefined],
    ]);
  });

  it('wraps the first column of the wrapped set, with one to three lines of words (#268)', () => {
    const { rows, columns } = measure().generate(3, 4, 'wrapped');

    expect(columns.map((c) => [c.wrap, c.width])).toEqual([
      [true, 8],
      [undefined, 8],
      [undefined, 8],
      [undefined, 8],
    ]);
    expect(rows.map((row) => String(row.cells[0]).split(' ').length)).toEqual([1, 4, 7]);
  });

  it('reports the header cells and their largest gap to the first body row (#264)', () => {
    const host = gridHost(gridRow(true, [100, 200]), gridRow(false, [103, 197]));

    const alignment = measure().cellOffsets(host);
    host.remove();

    expect(alignment.header).toEqual([
      { offset: 0, width: 100 },
      { offset: 100, width: 200 },
    ]);
    expect(alignment.maxGap).toBe(3);
  });

  it('skips the header cells whose column the data row does not render (#267)', () => {
    const host = gridHost(gridRow(true, [100, 200, 50]), gridRow(false, [100, null, null]));

    const alignment = measure().cellOffsets(host);
    host.remove();

    expect(alignment.header.length).toBe(3);
    expect(alignment.maxGap).toBe(0);
  });

  it('throws when the header or the data row has no cells (#267)', () => {
    const emptyData = gridHost(gridRow(true, [100]), gridRow(false, []));
    const noData = gridHost(gridRow(true, [100]));

    expect(() => measure().cellOffsets(emptyData)).toThrow('a row without cells');
    expect(() => measure().cellOffsets(noData)).toThrow('data row');
    emptyData.remove();
    noData.remove();
  });

  it('counts the cells of the data rows only (#267)', () => {
    const host = gridHost(gridRow(true, [10, 10, 10]), gridRow(false, [10, null, 10]));

    expect(measure().dataCellCount(host)).toBe(2);
    host.remove();
  });

  it('counts no cell of a pinned row as a data cell (#270)', () => {
    const host = gridHost(gridRow(true, [10, 10]), gridRow(false, [10, 10]));
    const pinned = document.createElement('div');
    pinned.className = 'pinned-rows bottom';
    pinned.append(gridRow(false, [10, 10]));
    host.append(pinned);

    expect(measure().dataCellCount(host)).toBe(2);
    host.remove();
  });

  it('sizes the wide set with varied widths, a row header and a column stuck at each end (#267)', () => {
    const { columns } = measure().generate(1, 100, 'wide');

    expect(columns.slice(0, 8).map((c) => c.width)).toEqual([6, 7, 8, 9, 10, 11, 12, 6]);
    expect(columns[0].pinned).toBe('start');
    expect(columns[99].pinned).toBe('end');
    expect(columns.filter((c) => c.pinned).length).toBe(2);
    expect(columns.filter((c) => c.rowHeader).map((c) => c.id)).toEqual(['c1']);
  });

  it('scrolls sideways by the step and turns back at either end (#267)', async () => {
    const { el, positions } = sidewaysScroller('ltr');

    await measure().scrollFrames(el, { axis: 'inline', durationMs: FOUR_FRAMES_MS });
    el.remove();

    expect(positions.slice(0, 4)).toEqual([50, 100, 50, 0]);
  });

  it('scrolls sideways towards negative positions in RTL (#267)', async () => {
    const { el, positions } = sidewaysScroller('rtl');

    await measure().scrollFrames(el, { axis: 'inline', durationMs: FOUR_FRAMES_MS });
    el.remove();

    expect(positions.slice(0, 4)).toEqual([-50, -100, -50, -0]);
  });

  it('counts the frames in which a probe at an edge of the band shows no cell (#267)', async () => {
    const stuck = (pin: string, rect: DOMRect): HTMLElement => {
      const cell = placed(document.createElement('div'), rect);
      cell.setAttribute('data-wj-grid-cell', '');
      cell.dataset['pin'] = pin;
      return cell;
    };
    const header = placed(document.createElement('div'), new DOMRect(0, 0, 400, 40));
    header.setAttribute('role', 'row');
    header.className = 'row header';
    header.append(
      stuck('start', new DOMRect(0, 0, 100, 40)),
      stuck('end', new DOMRect(350, 0, 50, 40)),
    );
    const host = placed(gridHost(header), new DOMRect(0, 0, 400, 300));
    Object.defineProperty(host, 'clientWidth', { value: 400 });
    Object.defineProperty(host, 'clientHeight', { value: 300 });
    const cell = document.createElement('div');
    cell.setAttribute('data-wj-grid-cell', '');
    const probes: string[] = [];
    let calls = 0;
    const elementFromPoint = vi.fn((x: number, y: number) => {
      probes.push(`${x},${y}`);
      return calls++ === 0 ? null : cell;
    });
    Object.defineProperty(document, 'elementFromPoint', {
      value: elementFromPoint,
      configurable: true,
    });

    const uncovered = await measure().bandCoverage(host, { durationMs: 200 });
    host.remove();
    Reflect.deleteProperty(document, 'elementFromPoint');

    expect(uncovered).toBe(1);
    expect(new Set(probes)).toEqual(new Set(['101,41', '349,41', '101,299', '349,299']));
  });

  it('generates the same data on every run', () => {
    expect(measure().generate(10, 4).rows).toEqual(measure().generate(10, 4).rows);
  });

  it('drags a handle once per frame and ends with a release (#261)', async () => {
    const handle = document.createElement('span');
    document.body.append(handle);
    const types: string[] = [];
    const xs: number[] = [];
    for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
      handle.addEventListener(type, (e) => {
        types.push(type);
        xs.push((e as PointerEvent).clientX);
      });
    }

    const deltas = await measure().dragFrames(handle, 200);
    handle.remove();

    expect(deltas.length).toBeGreaterThan(0);
    expect(types[0]).toBe('pointerdown');
    expect(types.at(-1)).toBe('pointerup');
    expect(types.filter((t) => t === 'pointermove').length).toBe(deltas.length + 1);
    expect(xs[1] - xs[0]).toBe(4);
  });

  it('reduces frame deltas to the dropped share, mean, p95 and max', () => {
    const deltas = [...Array.from({ length: 18 }, () => 16), 40, 50];

    expect(measure().frameStats(deltas)).toEqual({ dropped: 0.1, mean: 18.9, p95: 50, max: 50 });
  });

  it('counts dropped frames against the median, so the rule holds at 120 Hz', () => {
    const deltas = [...Array.from({ length: 18 }, () => 8), 16, 17];

    expect(measure().frameStats(deltas).dropped).toBe(0.1);
  });

  it('returns zeros for no frames', () => {
    expect(measure().frameStats([])).toEqual({ dropped: 0, mean: 0, p95: 0, max: 0 });
  });
});

/** A list that renders its items, and records when each of its renders ran. */
@Component({
  template: `<div #box>
      @for (item of items(); track item) {
        <p>{{ item }}</p>
      }
    </div>
    <span class="height">{{ height() }}</span>`,
})
class ListHost {
  readonly items = signal<readonly number[]>([]);
  readonly height = signal(0);
  readonly renders: number[] = [];
  readonly injector = inject(Injector);
  private readonly box = viewChild.required<ElementRef<HTMLElement>>('box');

  constructor() {
    afterEveryRender(() => this.renders.push(performance.now()));
  }

  /** From now on, every resize of the list writes its height: a second render, as a grid's. */
  watchHeight(): () => void {
    const observer = new ResizeObserver(([entry]) => this.height.set(entry.contentRect.height));
    observer.observe(this.box().nativeElement);
    return () => observer.disconnect();
  }
}

async function listHost(): Promise<ListHost> {
  const fixture = TestBed.createComponent(ListHost);
  await fixture.whenStable();
  return fixture.componentInstance;
}

/** A PerformanceObserver that reports `observed` on observe and `pending` on takeRecords. */
function fakeObserver(supported: string[], observed: object[], pending: object[]): void {
  class FakeObserver {
    static readonly supportedEntryTypes = supported;
    constructor(private readonly callback: (list: { getEntries(): object[] }) => void) {}
    observe(): void {
      this.callback({ getEntries: () => observed });
    }
    takeRecords(): object[] {
      return pending;
    }
    disconnect(): void {
      // Nothing to release.
    }
  }
  vi.stubGlobal('PerformanceObserver', FakeObserver);
}

describe('GridMeasure timing (#271)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('times a write to the paint after the rows render', async () => {
    const host = await listHost();

    const elapsed = await measure().timeToRender(() => host.items.set([1, 2, 3]), host.injector);

    expect(elapsed).toBeGreaterThanOrEqual(0);
    expect(document.querySelectorAll('p').length).toBe(3);
  });

  it('moves the end past a second render the first one caused (#271)', async () => {
    const host = await listHost();
    const unwatch = host.watchHeight();
    await measure().timeToRender(() => undefined, host.injector);
    let writeTime = 0;

    const elapsed = await measure().timeToRender(() => {
      writeTime = performance.now();
      host.items.set([1, 2, 3, 4, 5]);
    }, host.injector);
    unwatch();

    expect(host.height()).toBeGreaterThan(0);
    const lastRender = Math.max(...host.renders);
    expect(lastRender).toBeGreaterThan(writeTime);
    expect(writeTime + elapsed).toBeGreaterThanOrEqual(lastRender);
  });

  it('rejects when every frame renders again (#271)', async () => {
    const host = await listHost();
    let frame = 0;
    const loop = (): void => {
      host.items.update((items) => [...items, items.length]);
      frame = requestAnimationFrame(loop);
    };

    await expect(measure().timeToRender(loop, host.injector)).rejects.toThrow(
      'timeToRender: did not settle',
    );
    cancelAnimationFrame(frame);
  });

  it('sums the blocking time, takes the longest frame and counts the long frames (#271)', async () => {
    fakeObserver(
      ['long-animation-frame'],
      [{ duration: 80, blockingDuration: 30 }],
      [{ duration: 120, blockingDuration: 70 }],
    );
    const { el, positions } = sidewaysScroller('ltr');

    const cost = await measure().scrollCost(el, 'inline', 3);
    el.remove();

    expect(positions).toEqual([50, 100, 50]);
    expect(cost).toEqual({
      elapsedMs: expect.any(Number),
      steps: 3,
      blockingMs: 100,
      longestFrameMs: 120,
      longFrameCount: 2,
    });
    expect(cost.elapsedMs).toBeGreaterThan(0);
  });

  it('reports no long frame as zero (#271)', async () => {
    fakeObserver(['long-animation-frame'], [], []);
    const { el } = sidewaysScroller('ltr');

    const cost = await measure().scrollCost(el, 'block', 2);
    el.remove();

    expect(cost).toMatchObject({ blockingMs: 0, longestFrameMs: 0, longFrameCount: 0 });
  });

  it('rejects where the browser does not report long animation frames (#271)', async () => {
    fakeObserver([], [], []);

    await expect(measure().scrollCost(document.body, 'block', 1)).rejects.toThrow(
      'long-animation-frame is not supported',
    );
  });

  it('measures a real scroll where Chromium reports long animation frames (#271)', async () => {
    const { el } = sidewaysScroller('ltr');

    const cost = await measure().scrollCost(el, 'inline', 2);
    el.remove();

    expect(Number.isFinite(cost.blockingMs) && cost.blockingMs >= 0).toBe(true);
    expect(cost.longFrameCount).toBeGreaterThanOrEqual(0);
  });
});
