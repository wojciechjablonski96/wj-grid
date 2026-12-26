import { AnchorPlacement, anchorOf, scrollAfter } from './row-anchor';
import { rowAt, runningOffsets } from './row-offsets';

/** Rows of the given heights, as the anchor reads them, the row at an index with a detail. */
function placement(
  heights: readonly number[],
  details: Readonly<Record<number, number>> = {},
): AnchorPlacement {
  const offsets = runningOffsets(heights.map((height, index) => height + (details[index] ?? 0)));
  return {
    offsetOf: (index) => offsets.offsetOf(index),
    heightOf: (index) => heights[index],
    indexAt: (top) => rowAt(offsets, top),
  };
}

const TEN = Array.from({ length: 10 }, () => 2);

describe('anchorOf (#268, D8)', () => {
  it('takes the row at the top of the body without an active row in view', () => {
    expect(anchorOf(placement(TEN), 5, 8, -1)).toEqual({ index: 2, top: 4, whole: false });
    expect(anchorOf(placement(TEN), 5, 8, 9)).toEqual({ index: 2, top: 4, whole: false });
  });

  it('takes the active row while any part of it is in view', () => {
    expect(anchorOf(placement(TEN), 5, 8, 2)).toEqual({ index: 2, top: 4, whole: false });
    expect(anchorOf(placement(TEN), 5, 8, 4)).toEqual({ index: 4, top: 8, whole: true });
    expect(anchorOf(placement(TEN), 5, 8, 6)).toEqual({ index: 6, top: 12, whole: false });
  });
});

describe('scrollAfter (#268, D8 and D13)', () => {
  it('moves the scroll position by as much as the anchor moved', () => {
    const anchor = anchorOf(placement(TEN), 5, 8, -1);
    const taller = placement([6, ...TEN.slice(1)]);
    expect(scrollAfter(taller, anchor, 5, 8)).toBe(9);
  });

  it('stays put when only rows below the anchor change', () => {
    const anchor = anchorOf(placement(TEN), 5, 8, -1);
    expect(scrollAfter(placement([2, 2, 2, 9, ...TEN.slice(4)]), anchor, 5, 8)).toBe(5);
  });

  it('shows all of the active row that grew, when it was all in view', () => {
    // Row 9 (the last) was in view at 12 to 20; it grows to 6 rem.
    const anchor = anchorOf(placement(TEN), 12, 8, 9);
    expect(scrollAfter(placement([...TEN.slice(0, 9), 6]), anchor, 12, 8)).toBe(16);
  });

  it('never moves the top of the active row under the header', () => {
    const anchor = anchorOf(placement(TEN), 12, 8, 9);
    expect(scrollAfter(placement([...TEN.slice(0, 9), 20]), anchor, 12, 8)).toBe(18);
  });

  it('may go above the first row, where the caller stops it (#605)', () => {
    const anchor = { index: 0, top: 4, whole: false };
    expect(scrollAfter(placement(TEN), anchor, 1, 8)).toBe(-3);
  });
});

describe('the active row with an open detail (#287, D3)', () => {
  it('stays where it is as its detail grows past the view', () => {
    const anchor = anchorOf(placement(TEN, { 4: 3 }), 5, 8, 4);
    expect(anchor).toEqual({ index: 4, top: 8, whole: true });
    expect(scrollAfter(placement(TEN, { 4: 30 }), anchor, 5, 8)).toBe(5);
  });
});
