import {
  dataIndexOf,
  lastRow,
  NO_ROWS,
  placeOf,
  type RowCounts,
  rowOf,
  sectionPageTarget,
} from './row-sections';

const COUNTS: RowCounts = { top: 2, data: 5, bottom: 1 };

describe('lastRow', () => {
  it('counts every section', () => {
    expect(lastRow(COUNTS)).toBe(8);
    expect(lastRow(NO_ROWS)).toBe(0);
  });
});

describe('placeOf', () => {
  it.each([
    [0, { section: 'header' }],
    [1, { section: 'top', index: 0 }],
    [2, { section: 'top', index: 1 }],
    [3, { section: 'data', index: 0 }],
    [7, { section: 'data', index: 4 }],
    [8, { section: 'bottom', index: 0 }],
  ])('places row %s', (row, place) => {
    expect(placeOf(row, COUNTS)).toEqual(place);
  });

  it('gives the header without rows', () => {
    expect(placeOf(0, NO_ROWS)).toEqual({ section: 'header' });
  });

  it('places rows without top rows', () => {
    const counts = { top: 0, data: 4, bottom: 1 };
    expect(placeOf(1, counts)).toEqual({ section: 'data', index: 0 });
    expect(placeOf(5, counts)).toEqual({ section: 'bottom', index: 0 });
  });

  it('places rows without data rows', () => {
    const counts = { top: 1, data: 0, bottom: 1 };
    expect(placeOf(1, counts)).toEqual({ section: 'top', index: 0 });
    expect(placeOf(2, counts)).toEqual({ section: 'bottom', index: 0 });
  });
});

describe('rowOf', () => {
  it('inverts placeOf for every row below the header', () => {
    for (let row = 1; row <= lastRow(COUNTS); row++) {
      const place = placeOf(row, COUNTS);
      if (place.section !== 'header') {
        expect(rowOf(place.section, place.index, COUNTS)).toBe(row);
      }
    }
  });

  it('numbers data row i as row i + 1 without pinned rows, as before #270', () => {
    const counts = { top: 0, data: 5, bottom: 0 };
    expect([0, 1, 4].map((index) => rowOf('data', index, counts))).toEqual([1, 2, 5]);
  });
});

describe('sectionPageTarget', () => {
  // Data 0 is row 3, data 49 row 52, bottom 0 row 53.
  const counts = { top: 2, data: 50, bottom: 1 };
  const dataTarget = (position: number, direction: 1 | -1) =>
    direction > 0 ? Math.min(50, position + 10) : Math.max(1, position - 10);
  const target = (row: number, direction: 1 | -1) =>
    sectionPageTarget(row, direction, counts, dataTarget);

  it.each([
    ['the header', 0, 1, 12],
    ['a top row', 1, 1, 12],
    ['a top row', 2, -1, 2],
    ['a data row', 20, 1, 30],
    ['a data row', 20, -1, 10],
    ['the first data row', 3, -1, 3],
    ['the last data row', 52, 1, 52],
    ['the bottom row', 53, -1, 43],
    ['the bottom row', 53, 1, 53],
  ] as const)('moves from %s (row %s, direction %s) to row %s', (_, row, direction, expected) => {
    expect(target(row, direction)).toBe(expected);
  });

  it('stays without data rows', () => {
    for (const direction of [1, -1] as const) {
      expect(sectionPageTarget(0, direction, NO_ROWS, dataTarget)).toBe(0);
      expect(sectionPageTarget(1, direction, { top: 1, data: 0, bottom: 1 }, dataTarget)).toBe(1);
    }
  });

  it('never reaches the header from a row below it, so card layout needs no rule (#328)', () => {
    for (let row = 1; row <= lastRow(counts); row++) {
      expect(target(row, 1)).toBeGreaterThanOrEqual(1);
      expect(target(row, -1)).toBeGreaterThanOrEqual(1);
    }
  });

  it('gives the data target itself without pinned rows', () => {
    const plain = { top: 0, data: 50, bottom: 0 };
    expect(sectionPageTarget(0, 1, plain, dataTarget)).toBe(10);
    expect(sectionPageTarget(20, -1, plain, dataTarget)).toBe(10);
  });
});

describe('dataIndexOf', () => {
  it.each([
    [0, -1],
    [1, -1],
    [3, 0],
    [7, 4],
    [8, 4],
  ])('stands row %i for data row %i', (row, index) => {
    expect(dataIndexOf(placeOf(row, COUNTS), COUNTS)).toBe(index);
  });

  it('stands a bottom row for none without data rows', () => {
    const counts = { top: 0, data: 0, bottom: 1 };

    expect(dataIndexOf(placeOf(1, counts), counts)).toBe(-1);
  });
});
