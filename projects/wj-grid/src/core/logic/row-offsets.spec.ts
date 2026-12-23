import { fixedOffsets, offsetRange, pageTarget, rowAt, runningOffsets } from './row-offsets';
import { visibleRange } from './visible-range';

const OVERSCAN = 6;

/** The Page step before #268: data rows that fit below the header, minus one, at least one. */
function oldPageRows(viewport: number, header: number, row: number): number {
  return Math.max(1, Math.floor((viewport - header) / row) - 1);
}

/** The offsets of `count` rows of `height`, through the running sum. */
function evenRows(count: number, height: number) {
  return runningOffsets(new Array<number>(count).fill(height));
}

describe('runningOffsets', () => {
  it('sums the heights, one more entry than rows', () => {
    const offsets = runningOffsets([2, 4, 2]);
    expect([0, 1, 2, 3].map((index) => offsets.offsetOf(index))).toEqual([0, 2, 6, 8]);
  });

  it('has a total of 0 without rows', () => {
    expect(runningOffsets([]).offsetOf(0)).toBe(0);
  });

  it('replaces heights and sums again from the lowest changed row (D12)', () => {
    const offsets = runningOffsets([2, 2, 2, 2]);
    const next = offsets.withHeights(
      new Map([
        [2, 5],
        [1, 3],
      ]),
    );
    expect([0, 1, 2, 3, 4].map((index) => next.offsetOf(index))).toEqual([0, 2, 5, 10, 12]);
    expect(offsets.offsetOf(4)).toBe(8);
  });
});

describe('offsetOf(count)', () => {
  // PageUp from below the last data row reads it (#270, sectionPageTarget).
  it('is the height of all the rows, for both offset kinds', () => {
    expect(runningOffsets([2, 4, 2]).offsetOf(3)).toBe(8);
    expect(fixedOffsets(3, 2.5).offsetOf(3)).toBe(7.5);
  });
});

describe('rowAt', () => {
  const offsets = runningOffsets([2, 4, 2, 2]);

  it('finds the row that starts on a boundary', () => {
    expect(rowAt(offsets, 6)).toBe(2);
  });

  it('finds the row that contains a point inside it', () => {
    expect(rowAt(offsets, 5)).toBe(1);
  });

  it('stops at the last row past the total', () => {
    expect(rowAt(offsets, 50)).toBe(3);
  });

  it('gives 0 above the first row and without rows', () => {
    expect(rowAt(offsets, -3)).toBe(0);
    expect(rowAt(runningOffsets([]), 4)).toBe(0);
  });
});

describe('offsetRange', () => {
  it('renders nothing without rows', () => {
    expect(offsetRange(runningOffsets([]), 0, 10, OVERSCAN)).toEqual({ first: 0, end: 0 });
  });

  it('renders the one row there is', () => {
    expect(offsetRange(runningOffsets([2]), 0, 10, OVERSCAN)).toEqual({ first: 0, end: 1 });
  });

  it('clamps a scroll position past the total as visibleRange does', () => {
    expect(offsetRange(runningOffsets([2, 2]), 50, 10, OVERSCAN)).toEqual(
      visibleRange(50, 10, 2, 2, OVERSCAN),
    );
  });

  it('adds the overscan on each side of the rows in view', () => {
    expect(offsetRange(evenRows(100, 2), 100, 10, OVERSCAN)).toEqual({ first: 44, end: 61 });
  });

  it('fills the viewport from the first row in view', () => {
    // Rows from 6 rem: 2 (6 to 8), 3 (8 to 10), 4 (10 to 12, ends past 6 + 5 = 11).
    expect(offsetRange(runningOffsets([2, 4, 2, 2, 2, 2]), 6, 5, 0)).toEqual({ first: 2, end: 5 });
  });

  it('fills the viewport under a tall row that is partly scrolled off (#543)', () => {
    // Row 0 is 30 rem tall and scrolled 28 rem: rows 1 to 4 (30 to 38) fill 28 to 38.
    const offsets = runningOffsets([30, 2, 2, 2, 2, 2, 2]);

    expect(offsetRange(offsets, 28, 10, 0)).toEqual({ first: 0, end: 5 });
  });

  it.each([
    [0, 400, 40, 1000],
    [4000, 400, 40, 1000],
    [39_600, 400, 40, 1000],
    [39_000, 400, 40, 20],
    [0, 0, 40, 1000],
    [1234, 333, 2.5, 800],
  ])('equals visibleRange for rows of one height (top %d, size %d)', (top, size, row, count) => {
    expect(offsetRange(evenRows(count, row), top, size, OVERSCAN)).toEqual(
      visibleRange(top, size, row, count, OVERSCAN),
    );
  });
});

describe('pageTarget', () => {
  const HEADER = 2.5;

  describe.each([2, 2.5, 3.5])('with fixed rows of %s rem', (row) => {
    it.each([20, 33, 50])('moves as many rows as before #268 in a %s rem viewport', (viewport) => {
      const count = 200;
      const offsets = fixedOffsets(count, row);
      const step = oldPageRows(viewport, HEADER, row);
      const page = viewport - HEADER - row;
      for (const from of [0, 1, 100, count]) {
        expect(pageTarget(offsets, from, 1, page, row)).toBe(Math.min(count, from + step));
        expect(pageTarget(offsets, from, -1, page, row)).toBe(
          from === 0 ? 0 : Math.max(1, from - step),
        );
      }
    });
  });

  describe('with given heights', () => {
    // Data rows start at 0, 2, 14, 16, 18, 20, 22, 24, 26 and 28 rem; logical row = index + 1.
    const offsets = runningOffsets([2, 12, 2, 2, 2, 2, 2, 2, 2, 2]);

    it('moves at least one row from a row taller than the page', () => {
      expect(pageTarget(offsets, 2, 1, 10, 2)).toBe(3);
      expect(pageTarget(offsets, 3, -1, 10, 2)).toBe(2);
    });

    it('moves down by the rows that fit in the page', () => {
      // From 14 rem: the last row starting by 24 rem is data row 7.
      expect(pageTarget(offsets, 3, 1, 10, 2)).toBe(8);
    });

    it('moves up by the rows that fit in the page', () => {
      // From 24 rem: the first row starting from 14 rem is data row 2.
      expect(pageTarget(offsets, 8, -1, 10, 2)).toBe(3);
    });

    it('never moves up onto the header from a data row', () => {
      expect(pageTarget(offsets, 3, -1, 50, 2)).toBe(1);
      expect(pageTarget(offsets, 1, -1, 10, 2)).toBe(1);
    });

    it('keeps the header on Page Up and stops at the last row on Page Down', () => {
      expect(pageTarget(offsets, 0, -1, 10, 2)).toBe(0);
      expect(pageTarget(offsets, 9, 1, 50, 2)).toBe(10);
    });

    it('counts the header as a row of base height on Page Down', () => {
      // The header starts at -2 rem: the last row starting by 8 rem is data row 1 (at 2).
      expect(pageTarget(offsets, 0, 1, 10, 2)).toBe(2);
    });
  });

  it('stays on the header without rows', () => {
    expect(pageTarget(runningOffsets([]), 0, 1, 10, 2)).toBe(0);
  });
});
