import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { WjGridLayout } from '../core/model/wj-grid-layout';
import { RowLayout } from './row-layout';
import { RowMeasure } from './row-measure';

/** A `ResizeObserver` the spec drives by hand. */
class FakeObserver {
  static readonly instances: FakeObserver[] = [];
  readonly observed = new Set<Element>();
  disconnected = false;

  constructor(private readonly callback: ResizeObserverCallback) {
    FakeObserver.instances.push(this);
  }

  observe(element: Element): void {
    this.observed.add(element);
  }

  unobserve(element: Element): void {
    this.observed.delete(element);
  }

  disconnect(): void {
    this.disconnected = true;
    this.observed.clear();
  }

  /** Reports the border box height of each element, in px. */
  fire(heights: ReadonlyMap<Element, number>): void {
    const entries = [...heights].map(([target, blockSize]) => ({
      target,
      borderBoxSize: [{ blockSize, inlineSize: 0 }],
    }));
    this.callback(entries as unknown as ResizeObserverEntry[], this as unknown as ResizeObserver);
  }
}

const REM = 16;
const ROW = 2;

let host: HTMLElement;

beforeEach(() => {
  FakeObserver.instances.length = 0;
  vi.stubGlobal('ResizeObserver', FakeObserver);
  vi.stubGlobal('devicePixelRatio', 1);
  host = document.createElement('div');
  host.style.cssText = `height: ${10 * REM}px; overflow: auto;`;
  const content = document.createElement('div');
  content.style.height = `${100 * REM}px`;
  host.append(content);
  document.body.append(host);
});

afterEach(() => {
  host.remove();
  vi.unstubAllGlobals();
});

function setUp(count = 20, content = true, grow = false, bodyStart = 0) {
  const keys = Array.from({ length: count }, (_, index) => `r${index}`);
  const contentSized = signal(content);
  const scrolled = vi.fn();
  const activeIndex = signal(-1);
  const items = signal(keys);
  const layoutInput = signal<WjGridLayout>('table');
  const rootFontSize = signal(REM);
  const openDetails = signal<ReadonlySet<unknown>>(new Set());
  const layout = new RowLayout<string>({
    openDetails,
    items,
    keys: items,
    pinnedItems: signal([]),
    contentSized,
    layout: layoutInput,
    isPivoted: signal(false),
    baseRowHeight: signal(ROW),
    rowBase: signal(ROW),
    cardGuess: signal(ROW),
    rowMinHeight: signal(undefined),
    scrollTop: signal(0),
    viewportHeight: signal(10),
    growWithRows: signal(grow),
  });
  const measure = TestBed.runInInjectionContext(
    () =>
      new RowMeasure({
        host,
        layout,
        rootFontSize,
        // A top block that does not stick starts the rows `bodyStart` further down (#605).
        dataScroll: {
          read: () => host.scrollTop - bodyStart,
          write: (target) => (host.scrollTop = target + bodyStart),
          isAtRest: () => false,
        },
        bodyHeight: () => 8,
        activeIndex,
        scrolled,
        growWithRows: () => grow,
      }),
  );
  const elements = keys.map((key) => {
    const element = document.createElement('div');
    measure.register(element, key);
    return element;
  });
  TestBed.tick();
  return {
    layout,
    layoutInput,
    items,
    rootFontSize,
    measure,
    elements,
    contentSized,
    openDetails,
    scrolled,
    activeIndex,
  };
}

function observer(): FakeObserver {
  return FakeObserver.instances[FakeObserver.instances.length - 1];
}

describe('RowMeasure (#268, D6 to D8)', () => {
  it('observes rows only while they take the height of their content', () => {
    const { elements, contentSized, measure } = setUp(3, false);
    expect(FakeObserver.instances).toHaveLength(0);

    contentSized.set(true);
    TestBed.tick();
    expect([...observer().observed]).toEqual(elements);

    measure.unregister(elements[1]);
    expect(observer().observed.has(elements[1])).toBe(false);

    contentSized.set(false);
    TestBed.tick();
    expect(observer().disconnected).toBe(true);
  });

  it('gives the layout each height in rem, rounded to device pixels', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    const { layout, elements } = setUp(3);
    observer().fire(
      new Map([
        [elements[0], 3 * REM + 0.3],
        [elements[1], 0],
      ]),
    );
    expect(layout.heightOf(0)).toBe((3 * REM + 0.5) / REM);
    expect(layout.heightOf(1)).toBe(ROW);
  });

  it('measures nothing while the grid has no box', () => {
    const { layout, elements } = setUp(3);
    host.style.display = 'none';
    observer().fire(new Map([[elements[0], 6 * REM]]));
    expect(layout.heightOf(0)).toBe(ROW);
  });

  it('keeps the row at the top in place, after the next render', () => {
    const { elements, scrolled } = setUp();
    host.scrollTop = 4 * REM;
    observer().fire(new Map([[elements[0], 6 * REM]]));
    expect(host.scrollTop).toBe(4 * REM);

    TestBed.tick();
    expect(host.scrollTop).toBe(8 * REM);
    expect(scrolled).toHaveBeenCalledOnce();
  });

  it('adds up several measures before one render', () => {
    const { elements, scrolled } = setUp();
    host.scrollTop = 4 * REM;
    observer().fire(new Map([[elements[0], 6 * REM]]));
    observer().fire(new Map([[elements[1], 3 * REM]]));
    TestBed.tick();
    expect(host.scrollTop).toBe(9 * REM);
    expect(scrolled).toHaveBeenCalledOnce();
  });

  it('does not scroll when only rows below the top change', () => {
    const { elements, scrolled } = setUp();
    host.scrollTop = 4 * REM;
    observer().fire(new Map([[elements[5], 6 * REM]]));
    TestBed.tick();
    expect(host.scrollTop).toBe(4 * REM);
    expect(scrolled).not.toHaveBeenCalled();
  });

  it('shows all of the active row that grew (D13)', () => {
    const { elements, activeIndex } = setUp();
    activeIndex.set(3);
    observer().fire(new Map([[elements[3], 6 * REM]]));
    TestBed.tick();
    // Row 3 now runs from 6 to 12 rem; the body shows 8 rem.
    expect(host.scrollTop).toBe(4 * REM);
  });

  it('keeps the row at the top in place under a block that scrolls away, twice a frame (#605)', () => {
    const { elements } = setUp(20, true, false, 10 * REM);
    host.scrollTop = 14 * REM;
    observer().fire(new Map([[elements[0], 6 * REM]]));
    observer().fire(new Map([[elements[1], 3 * REM]]));
    TestBed.tick();
    expect(host.scrollTop).toBe(19 * REM);
  });

  it('does not scroll by itself for a row still below a block in view (#605)', () => {
    const { elements, activeIndex, scrolled } = setUp(20, true, false, 10 * REM);
    activeIndex.set(3);
    observer().fire(new Map([[elements[0], 6 * REM]]));
    TestBed.tick();
    expect(host.scrollTop).toBe(0);
    expect(scrolled).not.toHaveBeenCalled();
  });

  it('takes the heights but moves no scroll in a grid that grows with its rows (D9)', () => {
    const { layout, elements, scrolled } = setUp(20, true, true);
    host.scrollTop = 4 * REM;
    observer().fire(new Map([[elements[0], 6 * REM]]));
    TestBed.tick();
    expect(layout.heightOf(0)).toBe(6);
    expect(host.scrollTop).toBe(4 * REM);
    expect(scrolled).not.toHaveBeenCalled();
  });

  it('gives the key of a rendered row', () => {
    const { measure, elements } = setUp(3);
    expect(measure.keyOf(elements[1])).toBe('r1');
  });
});

describe('RowMeasure: a new epoch (#328, D6)', () => {
  it('observes every row again, so a row as tall as before reports too', () => {
    const { layoutInput, elements } = setUp(3);
    const unobserve = vi.spyOn(observer(), 'unobserve');
    const observe = vi.spyOn(observer(), 'observe');

    layoutInput.set('cards');
    TestBed.tick();

    expect(unobserve.mock.calls.map(([element]) => element)).toEqual(elements);
    expect(observe.mock.calls.map(([element]) => element)).toEqual(elements);
  });

  it('drops the heights measured on the old layout', () => {
    const { layout, layoutInput, elements } = setUp(3);

    layoutInput.set('cards');
    observer().fire(new Map([[elements[0], 6 * REM]]));
    expect(layout.heightOf(0)).toBe(ROW);

    TestBed.tick();
    observer().fire(new Map([[elements[0], 6 * REM]]));
    expect(layout.heightOf(0)).toBe(6);
  });

  it('measures again when the root font size changes', () => {
    const { layout, rootFontSize, elements } = setUp(3);
    const observe = vi.spyOn(observer(), 'observe');
    rootFontSize.set(2 * REM);
    TestBed.tick();

    expect(observe).toHaveBeenCalledTimes(3);
    observer().fire(new Map([[elements[0], 6 * REM]]));
    expect(layout.heightOf(0)).toBe(3);
  });
});

describe('RowMeasure: the switch anchor (#328, D12)', () => {
  /** Switches to cards, holding row `key` 1 rem below the top. */
  function switchHolding(key: string) {
    const t = setUp();
    t.layoutInput.set('cards');
    TestBed.tick();
    t.measure.holdAnchor({ key, distanceRem: 1, epoch: t.layout.epoch() });
    return t;
  }

  it('puts its row back on the first batch, then lets go', () => {
    const { elements } = switchHolding('r5');

    // Every card is estimated at 4 rem, so row 5 starts at 20 rem.
    observer().fire(new Map([[elements[0], 4 * REM]]));
    TestBed.tick();
    expect(host.scrollTop).toBe(19 * REM);

    host.scrollTop = 0;
    observer().fire(new Map([[elements[19], 8 * REM]]));
    TestBed.tick();
    expect(host.scrollTop).toBe(0);
  });

  it('applies when the batch changes no height', () => {
    const { layout, elements, measure } = switchHolding('r5');
    observer().fire(new Map([[elements[0], ROW * REM]]));
    TestBed.tick();
    measure.holdAnchor({ key: 'r5', distanceRem: 1, epoch: layout.epoch() });
    host.scrollTop = 0;

    observer().fire(new Map([[elements[0], ROW * REM]]));
    TestBed.tick();
    expect(host.scrollTop).toBe(9 * REM);
  });

  it('finds its row by key after a sort', () => {
    const { items, elements } = switchHolding('r5');
    items.update((keys) => [...keys].reverse());
    observer().fire(new Map([[elements[0], 4 * REM]]));
    TestBed.tick();
    expect(host.scrollTop).toBe(14 * 4 * REM - REM);
  });

  it('is dropped when its row is gone, or when another epoch has started', () => {
    const gone = switchHolding('missing');
    observer().fire(new Map([[gone.elements[0], 4 * REM]]));
    TestBed.tick();
    expect(host.scrollTop).toBe(0);

    const stale = switchHolding('r5');
    stale.layoutInput.set('table');
    TestBed.tick();
    observer().fire(new Map([[stale.elements[0], 4 * REM]]));
    TestBed.tick();
    expect(host.scrollTop).toBe(0);
  });
});
