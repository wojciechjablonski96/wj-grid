import {
  effectivePageSize,
  offeredPageSizes,
  pageCount,
  pageIndexAfterSizeChange,
  pageRange,
  shownPageIndex,
} from './pager-math';

describe('pager math (#269)', () => {
  it('counts at least one page', () => {
    expect(pageCount(0, 25)).toBe(1);
    expect(pageCount(25, 25)).toBe(1);
    expect(pageCount(26, 25)).toBe(2);
  });

  it('clamps and floors the shown index (D5)', () => {
    expect(shownPageIndex(9, 3)).toBe(2);
    expect(shownPageIndex(-1, 3)).toBe(0);
    expect(shownPageIndex(1.5, 3)).toBe(1);
    expect(shownPageIndex(Number.NaN, 3)).toBe(0);
  });

  it('falls back to 25 rows for a size that is not a whole number of at least 1', () => {
    expect(effectivePageSize(0)).toBe(25);
    expect(effectivePageSize(-5)).toBe(25);
    expect(effectivePageSize(Number.NaN)).toBe(25);
    expect(effectivePageSize(2.5)).toBe(2);
  });

  it('cuts a page at the row count', () => {
    expect(pageRange(1, 25, 30)).toEqual({ start: 25, end: 30 });
    expect(pageRange(0, 25, 0)).toEqual({ start: 0, end: 0 });
  });

  it('keeps the first row shown after a size change (D11)', () => {
    expect(pageIndexAfterSizeChange(50, 50)).toBe(1);
    expect(pageIndexAfterSizeChange(0, 50)).toBe(0);
  });

  it('offers whole sizes of at least 1, once each, with the size in use, sorted', () => {
    expect(offeredPageSizes([50, 10, 10, 0], 25)).toEqual([10, 25, 50]);
  });
});
