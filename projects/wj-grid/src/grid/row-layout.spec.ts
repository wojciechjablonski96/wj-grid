import { computed, signal } from '@angular/core';
import type { WjGridLayout } from '../core/model/wj-grid-layout';
import { RowLayout, RowMinHeight } from './row-layout';

interface Row {
  id: number;
  height?: number;
}

function rows(count: number, heights: Record<number, number> = {}): Row[] {
  return Array.from({ length: count }, (_, id) => ({ id, height: heights[id] }));
}

function setUp(items: readonly Row[], rowMinHeight?: RowMinHeight<Row>, contentSized = false) {
  const itemsInput = signal<readonly Row[]>(items);
  const keysRead = vi.fn();
  const layoutInput = signal<WjGridLayout>('table');
  const baseRowHeight = signal(2);
  const inputs = {
    openDetails: signal<ReadonlySet<unknown>>(new Set()),
    items: itemsInput,
    pinnedItems: signal<readonly Row[]>([]),
    keys: computed(() => {
      keysRead();
      return itemsInput().map((row) => row.id);
    }),
    contentSized: signal(contentSized),
    isPivoted: signal(false),
    baseRowHeight,
    // As `WjGrid.rowBase`: a card is at least 3 rem.
    rowBase: computed(() =>
      layoutInput() === 'cards' ? Math.max(3, baseRowHeight()) : baseRowHeight(),
    ),
    cardGuess: signal(10),
    rowMinHeight: signal<RowMinHeight<Row> | undefined>(rowMinHeight),
    scrollTop: signal(0),
    viewportHeight: signal(20),
    growWithRows: signal(false),
  };
  const layout = new RowLayout<Row>({ ...inputs, layout: layoutInput });
  return { layout, layoutInput, keysRead, ...inputs };
}

const byHeight: RowMinHeight<Row> = (row) => row.height ?? 0;

describe('RowLayout', () => {
  describe('with fixed rows', () => {
    it('places every row at the base height', () => {
      const { layout } = setUp(rows(100));
      expect(layout.mode()).toBe('fixed');
      expect(layout.offsetOf(10)).toBe(20);
      expect(layout.heightOf(10)).toBe(2);
      expect(layout.total()).toBe(200);
    });

    it('builds no array of heights', () => {
      const spy = vi.spyOn(Array.prototype, 'map');
      const { layout } = setUp(rows(100));
      spy.mockClear();
      layout.total();
      layout.range();
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    });

    it('keeps the same range for a scroll that changes no rendered row', () => {
      const { layout, scrollTop } = setUp(rows(100));
      const range = layout.range();
      expect(range).toEqual({ first: 0, end: 16 });

      scrollTop.set(0.1);
      expect(layout.range()).toBe(range);

      scrollTop.set(40);
      expect(layout.range()).toEqual({ first: 14, end: 36 });
    });

    it('follows the base height of the density', () => {
      const { layout, baseRowHeight } = setUp(rows(10));
      baseRowHeight.set(3.5);
      expect(layout.total()).toBe(35);
    });
  });

  describe('with given heights', () => {
    it('places each row at the sum of the heights above it (CUJ 1)', () => {
      const { layout } = setUp(rows(4, { 1: 4 }), byHeight);
      expect(layout.mode()).toBe('given');
      expect([0, 1, 2, 3].map((index) => layout.offsetOf(index))).toEqual([0, 2, 6, 8]);
      expect(layout.heightOf(1)).toBe(4);
      expect(layout.total()).toBe(10);
    });

    it.each([
      ['not a number', Number.NaN],
      ['infinite', Number.POSITIVE_INFINITY],
      ['below the base height', 1],
      ['negative', -4],
    ])('uses the base height for a value %s', (_, value) => {
      const { layout } = setUp(rows(2), () => value);
      expect(layout.heightOf(0)).toBe(2);
      expect(layout.total()).toBe(4);
    });

    it('renders the rows that fill the viewport, plus the overscan', () => {
      // Rows 0 to 9 are 4 rem, the rest 2 rem: 40 rem down, row 10 starts.
      const tall = Object.fromEntries(Array.from({ length: 10 }, (_, id) => [id, 4]));
      const { layout, scrollTop } = setUp(rows(100, tall), byHeight);
      scrollTop.set(40);
      expect(layout.range()).toEqual({ first: 4, end: 26 });
    });

    it('calls rowMinHeight once per row while the function stays, across a sort', () => {
      const calls = vi.fn(byHeight);
      const items = rows(5, { 2: 6 });
      const { layout, items: input } = setUp(items, calls);
      layout.total();
      input.set([...items].reverse());
      expect(layout.offsetOf(2)).toBe(4);
      expect(layout.heightOf(2)).toBe(6);
      expect(calls).toHaveBeenCalledTimes(5);
    });

    it('calls rowMinHeight again for new rows and for a new function', () => {
      const calls = vi.fn(byHeight);
      const { layout, items, rowMinHeight } = setUp(rows(3), calls);
      layout.total();
      items.set(rows(3));
      layout.total();
      expect(calls).toHaveBeenCalledTimes(6);

      rowMinHeight.set(() => 3);
      expect(layout.total()).toBe(9);
    });

    it('goes back to fixed rows without the function', () => {
      const { layout, rowMinHeight } = setUp(rows(3, { 0: 5 }), byHeight);
      expect(layout.total()).toBe(9);
      rowMinHeight.set(undefined);
      expect(layout.mode()).toBe('fixed');
      expect(layout.total()).toBe(6);
    });

    it('lands a Page key by height', () => {
      const { layout } = setUp(rows(10, { 1: 12 }), byHeight);
      expect(layout.pageTarget(2, 1, 10)).toBe(3);
      expect(layout.pageTarget(3, 1, 10)).toBe(8);
    });
  });

  describe('with heights measured from the content', () => {
    /** Measured heights by row id. */
    const heights = (entries: Record<number, number>) =>
      new Map(Object.entries(entries).map(([id, height]) => [Number(id), height]));

    it('estimates each row at its minimum until it is measured (D7)', () => {
      const { layout } = setUp(rows(4, { 1: 5 }), byHeight, true);
      expect(layout.mode()).toBe('content');
      expect(layout.total()).toBe(11);
    });

    it('places rows by their measured heights, never below the minimum (D6)', () => {
      const { layout } = setUp(rows(4, { 1: 5 }), byHeight, true);
      expect(layout.measured(heights({ 0: 4, 1: 3, 3: 1 }))).toBe(true);
      expect([0, 1, 2, 3].map((index) => layout.offsetOf(index))).toEqual([0, 4, 9, 11]);
      expect(layout.total()).toBe(13);
    });

    it('reports no change for heights it already has', () => {
      const { layout } = setUp(rows(4), undefined, true);
      layout.measured(heights({ 0: 4 }));
      expect(layout.measured(heights({ 0: 4, 1: 2 }))).toBe(false);
      expect(layout.measured(heights({ 9: 4 }))).toBe(false);
    });

    it('keeps measured heights by key across a sort', () => {
      const items = rows(3);
      const { layout, items: input } = setUp(items, undefined, true);
      layout.measured(heights({ 0: 6 }));
      input.set([...items].reverse());
      expect(layout.heightOf(2)).toBe(6);
      expect(layout.total()).toBe(10);
    });

    it('prunes the heights of rows no longer shown', () => {
      const items = rows(3);
      const { layout, items: input } = setUp(items, undefined, true);
      layout.measured(heights({ 0: 6 }));
      input.set(items.slice(1));
      layout.total();
      input.set(items);
      expect(layout.heightOf(0)).toBe(2);
    });

    it('forgets measured heights when the density changes or the content mode ends', () => {
      const { layout, baseRowHeight, contentSized } = setUp(rows(2), undefined, true);
      layout.measured(heights({ 0: 6 }));
      baseRowHeight.set(3);
      expect(layout.total()).toBe(6);

      layout.measured(heights({ 0: 6 }));
      contentSized.set(false);
      expect(layout.mode()).toBe('fixed');
      expect(layout.measured(heights({ 0: 8 }))).toBe(false);
      contentSized.set(true);
      expect(layout.total()).toBe(6);
    });

    it('reads no keys outside the content mode', () => {
      const { layout, keysRead } = setUp(rows(5), byHeight);
      layout.measured(heights({ 0: 6 }));
      layout.total();
      layout.range();
      expect(keysRead).not.toHaveBeenCalled();
    });

    it('finds the row at a height', () => {
      const { layout } = setUp(rows(4), undefined, true);
      layout.measured(heights({ 0: 6 }));
      expect(layout.indexAt(5.9)).toBe(0);
      expect(layout.indexAt(6)).toBe(1);
    });
  });

  describe('growing with the rows (D9)', () => {
    it('renders every row, at any scroll position, in every mode', () => {
      const fixed = setUp(rows(100));
      fixed.growWithRows.set(true);
      expect(fixed.layout.range()).toEqual({ first: 0, end: 100 });
      fixed.scrollTop.set(50);
      expect(fixed.layout.range()).toEqual({ first: 0, end: 100 });

      const given = setUp(rows(30, { 3: 6 }), byHeight);
      given.growWithRows.set(true);
      expect(given.layout.range()).toEqual({ first: 0, end: 30 });
    });
  });

  describe('pinned rows (#270)', () => {
    const TOTAL: Row = { id: -1, height: 5 };

    it('gives each pinned row the base height without rowMinHeight', () => {
      const { layout, pinnedItems } = setUp(rows(3));
      pinnedItems.set([TOTAL]);

      expect(layout.pinnedMinHeights().get(TOTAL)).toBe(2);
    });

    it('gives each pinned row its rowMinHeight, at least the base height', () => {
      const low: Row = { id: -2, height: 1 };
      const { layout, pinnedItems } = setUp(rows(3), byHeight);
      pinnedItems.set([TOTAL, low]);

      expect(layout.pinnedMinHeights().get(TOTAL)).toBe(5);
      expect(layout.pinnedMinHeights().get(low)).toBe(2);
    });

    it('calls rowMinHeight again only for a new pinned object', () => {
      const calls = vi.fn(byHeight);
      const { layout, items, pinnedItems } = setUp(rows(3), calls);
      pinnedItems.set([TOTAL]);
      layout.pinnedMinHeights();
      layout.total();
      calls.mockClear();

      items.set(rows(4));
      pinnedItems.set([TOTAL]);
      layout.pinnedMinHeights();
      expect(calls).not.toHaveBeenCalledWith(TOTAL);

      const next = { ...TOTAL };
      pinnedItems.set([next]);
      layout.pinnedMinHeights();
      expect(calls).toHaveBeenCalledWith(next);
      expect(calls.mock.calls.filter(([row]) => row.id === -1)).toHaveLength(1);
    });
  });
});

describe('RowLayout: cards (#328, D6)', () => {
  const heights = (entries: Record<number, number>) =>
    new Map(Object.entries(entries).map(([id, height]) => [Number(id), height]));

  function setUpCards(items: readonly Row[], rowMinHeight?: RowMinHeight<Row>) {
    const t = setUp(items, rowMinHeight);
    t.layoutInput.set('cards');
    return t;
  }

  it('sizes cards by their content, with no wrapping column', () => {
    expect(setUpCards(rows(4)).layout.mode()).toBe('content');
  });

  it('gives a card at least the card minimum, or its rowMinHeight', () => {
    const total: Row = { id: -1 };
    const { layout, pinnedItems } = setUpCards(rows(3, { 1: 5 }), byHeight);
    pinnedItems.set([total]);

    expect([0, 1].map((index) => layout.minHeightOf(index))).toEqual([3, 5]);
    expect(layout.pinnedMinHeights().get(total)).toBe(3);
  });

  it('estimates every card by the guess until the first measure', () => {
    const { layout } = setUpCards(rows(4, { 1: 12 }), byHeight);
    expect([0, 1].map((index) => layout.heightOf(index))).toEqual([10, 12]);
    expect(layout.total()).toBe(42);
  });

  it('estimates the others by the mean of the first batch, after the minimum', () => {
    const { layout } = setUpCards(rows(10));

    // The mean of 6 and 3, as a card of 1 rem takes the minimum.
    expect(layout.measured(heights({ 2: 6, 3: 1 }))).toBe(true);

    expect([2, 3, 4].map((index) => layout.heightOf(index))).toEqual([6, 3, 4.5]);
    expect(layout.total()).toBe(6 + 3 + 8 * 4.5);
  });

  it('reports a move for the first batch even when no measured card changed', () => {
    const { layout } = setUpCards(rows(3));
    expect(layout.measured(heights({ 0: 10 }))).toBe(true);
    expect(layout.measured(heights({ 1: 10 }))).toBe(false);
  });

  it('waits for a batch with a card still shown', () => {
    const { layout } = setUpCards(rows(3));
    expect(layout.measured(heights({ 99: 4 }))).toBe(false);
    expect(layout.total()).toBe(30);
  });

  it('keeps the estimate on later measures, new rows and an empty list', () => {
    const { layout, items } = setUpCards(rows(4));
    layout.measured(heights({ 0: 5 }));
    layout.measured(heights({ 1: 9 }));
    expect(layout.total()).toBe(5 + 9 + 5 + 5);

    items.set([]);
    expect(layout.total()).toBe(0);
    items.set([{ id: 20 }, { id: 21 }]);
    expect(layout.total()).toBe(10);
  });

  it('forgets heights and estimate on a switch and on every density change', () => {
    const { layout, layoutInput, baseRowHeight } = setUpCards(rows(2));
    layout.measured(heights({ 0: 5 }));

    // The card minimum stays 3 rem, yet the content of a card changes with the density.
    baseRowHeight.set(2.5);
    expect(layout.total()).toBe(20);

    layout.measured(heights({ 0: 5 }));
    layoutInput.set('table');
    expect(layout.total()).toBe(5);
    layoutInput.set('cards');
    expect(layout.total()).toBe(20);
  });

  it('forgets heights and estimate when the grid is pivoted, whose cards are others (#888)', () => {
    const { layout, isPivoted } = setUpCards(rows(2));
    const first = layout.epoch();
    layout.measured(heights({ 0: 5 }));
    expect(layout.total()).toBe(10);

    isPivoted.set(true);
    expect(layout.total()).toBe(20);
    expect(layout.epoch()).toBe(first + 1);
  });

  it('counts an epoch per switch or density change, never for new rows', () => {
    const { layout, layoutInput, baseRowHeight, items } = setUp(rows(2), undefined, true);
    const first = layout.epoch();
    items.set(rows(5));
    expect(layout.epoch()).toBe(first);

    layoutInput.set('cards');
    expect(layout.epoch()).toBe(first + 1);
    baseRowHeight.set(2.5);
    expect(layout.epoch()).toBe(first + 2);
  });

  it('keeps the minimum as the estimate of a table row', () => {
    const { layout } = setUp(rows(3), undefined, true);
    layout.measured(heights({ 0: 8 }));
    expect(layout.total()).toBe(12);
  });

  it('finds the index of a key', () => {
    const { layout } = setUpCards(rows(3));
    expect(layout.indexOfKey(2)).toBe(2);
    expect(layout.indexOfKey(9)).toBeUndefined();
  });

  describe('with open details (#287, D3)', () => {
    it('adds a guess to the row until the detail is measured', () => {
      const { layout, openDetails } = setUp(rows(10));
      openDetails.set(new Set([2]));
      expect(layout.mode()).toBe('given');
      expect(layout.heightOf(2)).toBe(2);
      expect(layout.extentOf(2)).toBe(12);
      expect(layout.offsetOf(3)).toBe(16);
      expect(layout.measuredDetails(new Map([[2, 5]]))).toBe(true);
      expect(layout.heightOf(2)).toBe(2);
      expect(layout.offsetOf(3)).toBe(11);
      expect(layout.total()).toBe(25);
      expect(layout.hasMeasuredDetail(2)).toBe(true);
      expect(layout.measuredDetails(new Map([[2, 5]]))).toBe(false);
    });

    it('goes back to the arithmetic of one height once all are closed', () => {
      const { layout, openDetails } = setUp(rows(10));
      openDetails.set(new Set([2]));
      layout.measuredDetails(new Map([[2, 5]]));
      openDetails.set(new Set());
      expect(layout.mode()).toBe('fixed');
      expect(layout.total()).toBe(20);
      openDetails.set(new Set([2]));
      expect(layout.extentOf(2)).toBe(12);
    });

    it('keeps the height of a detail as its row moves, and as others open', () => {
      const { layout, openDetails, items } = setUp(rows(4), byHeight);
      openDetails.set(new Set([0]));
      layout.measuredDetails(new Map([[0, 4]]));
      items.set([...rows(4)].reverse());
      openDetails.set(new Set([0, 1]));
      expect(layout.extentOf(3)).toBe(6);
      expect(layout.extentOf(2)).toBe(12);
    });

    it('keeps the two heights apart when the content sizes the rows', () => {
      const { layout, openDetails } = setUp(rows(4), undefined, true);
      openDetails.set(new Set([1]));
      layout.measuredDetails(new Map([[1, 7]]));
      layout.measured(new Map([[1, 3]]));
      expect(layout.heightOf(1)).toBe(3);
      expect(layout.extentOf(1)).toBe(10);
    });

    it('takes no height of a detail that has closed', () => {
      const { layout, openDetails } = setUp(rows(4));
      openDetails.set(new Set([1]));
      expect(layout.measuredDetails(new Map([[0, 7]]))).toBe(false);
      expect(layout.total()).toBe(18);
    });
  });
});
