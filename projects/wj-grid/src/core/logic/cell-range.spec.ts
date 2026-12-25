import { type CellRect, dataColumnNear, edgesAt, isOneCell, rectBetween } from './cell-range';

const RECT: CellRect = { firstRow: 2, lastRow: 4, firstColumn: 1, lastColumn: 3 };

describe('rectBetween (#276, D2)', () => {
  it('is the same from any two opposite corners', () => {
    expect(rectBetween({ row: 2, column: 1 }, { row: 4, column: 3 })).toEqual(RECT);
    expect(rectBetween({ row: 4, column: 1 }, { row: 2, column: 3 })).toEqual(RECT);
    expect(rectBetween({ row: 4, column: 3 }, { row: 2, column: 1 })).toEqual(RECT);
  });

  it('knows a rectangle of one cell', () => {
    expect(isOneCell(rectBetween({ row: 2, column: 1 }, { row: 2, column: 1 }))).toBe(true);
    expect(isOneCell(rectBetween({ row: 2, column: 1 }, { row: 2, column: 2 }))).toBe(false);
    expect(isOneCell(rectBetween({ row: 2, column: 1 }, { row: 3, column: 1 }))).toBe(false);
  });
});

describe('edgesAt (#276, D6)', () => {
  it.each([
    [2, 1, 'top start'],
    [2, 2, 'top'],
    [2, 3, 'top end'],
    [3, 1, 'start'],
    [3, 2, ''],
    [4, 3, 'bottom end'],
  ])('row %i, column %i: "%s"', (row, column, edges) => {
    expect(edgesAt(RECT, row, column)).toBe(edges);
  });

  it('has every edge in a range of one row or column', () => {
    const row = rectBetween({ row: 1, column: 0 }, { row: 1, column: 1 });
    expect(edgesAt(row, 1, 0)).toBe('top bottom start');
  });

  it.each([
    [1, 2],
    [5, 2],
    [3, 0],
    [3, 4],
  ])('is null outside: row %i, column %i', (row, column) => {
    expect(edgesAt(RECT, row, column)).toBeNull();
  });
});

describe('dataColumnNear (#276, D3)', () => {
  // Column 0 and 3 are of checkboxes.
  const isData = [false, true, true, false, true];

  it.each([
    ['a data column stays', 2, 1, 2],
    ['steps over checkboxes to the end', 3, 2, 4],
    ['steps over checkboxes to the start', 3, 4, 2],
    ['comes back from checkboxes at the edge', 0, 2, 1],
    ['stays where it was next to them', 0, 1, 1],
  ])('%s', (_name, target, from, expected) => {
    expect(dataColumnNear(target, from, isData)).toBe(expected);
  });
});
