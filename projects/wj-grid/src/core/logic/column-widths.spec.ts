import { ColumnSizing, columnWidths, sameWidths } from './column-widths';

const flexible = (grow = 1, minRem = 5, maxRem = Infinity): ColumnSizing => ({
  grow,
  basisRem: 0,
  minRem,
  maxRem,
});

const fixed = (widthRem: number, minRem = 0, maxRem = Infinity): ColumnSizing => ({
  grow: 0,
  basisRem: widthRem,
  minRem,
  maxRem,
});

const stuck = (widthRem: number): ColumnSizing => fixed(widthRem, widthRem, widthRem);

const total = (widths: readonly number[]): number => widths.reduce((sum, width) => sum + width, 0);

describe('columnWidths: the mapping of each kind of column', () => {
  it('shares the free space between flexible columns by grow', () => {
    expect(columnWidths([flexible(1), flexible(2), flexible(1)], 40)).toEqual([10, 20, 10]);
  });

  it('keeps a fixed column at its basis and shares the rest', () => {
    expect(columnWidths([fixed(8), flexible(), flexible()], 30)).toEqual([8, 11, 11]);
  });

  it('keeps a stuck column at its pinned width', () => {
    expect(columnWidths([stuck(10), flexible()], 30)).toEqual([10, 20]);
  });

  it('keeps a resized column at its width, within its own limits', () => {
    expect(columnWidths([fixed(20, 5, 15), flexible()], 40)).toEqual([15, 25]);
  });

  it('gives an empty list for no columns', () => {
    expect(columnWidths([], 40)).toEqual([]);
  });
});

describe('columnWidths: limits', () => {
  it('freezes a column at its maximum and shares the rest again', () => {
    expect(columnWidths([flexible(1, 5, 10), flexible(), flexible()], 50)).toEqual([10, 20, 20]);
  });

  it('freezes a column at its minimum and shares the rest again', () => {
    expect(columnWidths([flexible(1, 15), flexible(), flexible()], 30)).toEqual([15, 7.5, 7.5]);
  });

  it('lets the minimum win over the maximum', () => {
    expect(columnWidths([flexible(1, 12, 10), flexible()], 30)).toEqual([12, 18]);
  });

  it('freezes only the minimums when they add more than the maximums take away', () => {
    // A share of 10 each: the first is raised to 15 (+5), the second capped at 8 (-2).
    const widths = columnWidths([flexible(1, 15), flexible(1, 5, 8), flexible()], 30);

    expect(widths).toEqual([15, 7.5, 7.5]);
  });

  it('keeps every column at its starting width when they do not fit', () => {
    expect(columnWidths([flexible(), fixed(8), flexible(1, 12)], 20)).toEqual([5, 8, 12]);
  });

  it('keeps every column at its starting width before the first measure', () => {
    expect(columnWidths([flexible(), fixed(8), flexible(2, 1, 4)], Infinity)).toEqual([5, 8, 1]);
  });
});

describe('columnWidths: fractions', () => {
  it('shares only part of the space when the grow factors sum to less than 1', () => {
    expect(columnWidths([flexible(0.25, 0), flexible(0.25, 0)], 40)).toEqual([10, 10]);
  });

  it('rounds shared widths down to 1/64 rem and never exceeds the grid', () => {
    const widths = columnWidths([flexible(), flexible(), flexible()], 50);

    for (const width of widths) {
      expect(Number.isInteger(width * 64)).toBe(true);
    }
    expect(total(widths)).toBeLessThanOrEqual(50);
    expect(50 - total(widths)).toBeLessThan(1 / 64);
  });

  it('keeps every offset within 1/64 rem of the exact one', () => {
    const widths = columnWidths([flexible(), flexible(), flexible(), flexible(), flexible()], 33);
    let offset = 0;

    widths.forEach((width, index) => {
      offset += width;
      expect((33 / 5) * (index + 1) - offset).toBeLessThan(1 / 64);
    });
  });

  it('does not round a fixed or limited width', () => {
    const widths = columnWidths([flexible(), fixed(8.3), flexible(1, 5, 7.1), flexible()], 50);

    expect(widths[1]).toBe(8.3);
    expect(widths[2]).toBe(7.1);
  });
});

describe('sameWidths', () => {
  it('compares by value', () => {
    expect(sameWidths([1, 2], [1, 2])).toBe(true);
    expect(sameWidths([1, 2], [1, 3])).toBe(false);
    expect(sameWidths([1, 2], [1])).toBe(false);
  });
});
