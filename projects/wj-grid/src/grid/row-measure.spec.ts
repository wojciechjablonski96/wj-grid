import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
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

describe('RowMeasure (#268, D6 to D8)', () => {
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

  function setUp(count = 20, content = true, grow = false) {
    const keys = Array.from({ length: count }, (_, index) => `r${index}`);
    const contentSized = signal(content);
    const scrolled = vi.fn();
    const activeIndex = signal(-1);
    const layout = new RowLayout<string>({
      items: signal(keys),
      keys: signal(keys),
      pinnedItems: signal([]),
      contentSized,
      baseRowHeight: signal(ROW),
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
          rootFontSize: signal(REM),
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
    return { layout, measure, elements, contentSized, scrolled, activeIndex };
  }

  function observer(): FakeObserver {
    return FakeObserver.instances[FakeObserver.instances.length - 1];
  }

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

  it('takes the heights but moves no scroll in a grid that grows with its rows (D9)', () => {
    const { layout, elements, scrolled } = setUp(20, true, true);
    host.scrollTop = 4 * REM;
    observer().fire(new Map([[elements[0], 6 * REM]]));
    TestBed.tick();
    expect(layout.heightOf(0)).toBe(6);
    expect(host.scrollTop).toBe(4 * REM);
    expect(scrolled).not.toHaveBeenCalled();
  });
});
