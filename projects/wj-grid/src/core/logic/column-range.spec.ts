import { columnRange, type ColumnRangeInput } from './column-range';

/** Ten columns of 8 rem (total 80), band 40, overscan 16, nothing stuck, unless overridden. */
function range(changes: Partial<ColumnRangeInput>) {
  return columnRange({
    widths: new Array<number>(10).fill(8),
    stuckStart: 0,
    stuckEnd: 0,
    scroll: 0,
    band: 40,
    overscan: 16,
    ...changes,
  });
}

describe('columnRange', () => {
  it('renders the band and the overscan past its end at the start', () => {
    // Meets [0, 56).
    expect(range({ scroll: 0 })).toEqual({ first: 0, end: 7 });
  });

  it('renders the overscan on both sides in the middle', () => {
    // Meets [4, 76).
    expect(range({ scroll: 20 })).toEqual({ first: 0, end: 10 });
  });

  it('clamps a scroll past the total less the band', () => {
    // Scroll 40, meets [24, 96).
    expect(range({ scroll: 70 })).toEqual({ first: 3, end: 10 });
  });

  it('renders the columns that meet the band without overscan', () => {
    // Column 7 (56 to 64) meets [20, 60).
    expect(range({ scroll: 20, overscan: 0 })).toEqual({ first: 2, end: 8 });
  });

  it('leaves out a column that starts at the end of the band', () => {
    // Column 7 starts at 56, the end of [16, 56).
    expect(range({ scroll: 16, overscan: 0 })).toEqual({ first: 2, end: 7 });
  });

  it('shifts the scrolling run past the stuck columns, and never includes them', () => {
    // A run of 7 columns, shifted by 2.
    expect(range({ stuckStart: 2, stuckEnd: 1, overscan: 0 })).toEqual({ first: 2, end: 7 });
  });

  it('finds the columns of mixed widths', () => {
    // Column 1 (4 to 34) holds the scroll and the whole band.
    expect(range({ widths: [4, 30, 6, 8, 8], scroll: 10, band: 10, overscan: 0 })).toEqual({
      first: 1,
      end: 2,
    });
  });

  it('renders every column when the band is wider than the total', () => {
    expect(range({ band: 100 })).toEqual({ first: 0, end: 10 });
  });

  it('renders nothing without a band', () => {
    // The overscan alone would give { first: 0, end: 2 }.
    expect(range({ band: 0 })).toEqual({ first: 0, end: 0 });
  });

  it('renders nothing when every column is stuck', () => {
    expect(range({ stuckStart: 10 })).toEqual({ first: 10, end: 10 });
  });

  it('renders nothing without columns', () => {
    expect(range({ widths: [] })).toEqual({ first: 0, end: 0 });
  });

  it('leaves out a column of width 0 at the end of the band', () => {
    // Column 2 starts at 16, the end of [0, 16).
    expect(range({ widths: [8, 8, 0, 8], band: 16, overscan: 0 })).toEqual({ first: 0, end: 2 });
  });
});
