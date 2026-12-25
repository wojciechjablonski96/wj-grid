import { withRowChanges } from './row-changes';

interface Shift {
  readonly id: number;
  readonly hours: number;
}

const rowId = (shift: Shift): number => shift.id;
const shift = (id: number, hours = 8): Shift => ({ id, hours });
const ids = (rows: readonly Shift[]): number[] => rows.map(rowId);

describe('withRowChanges', () => {
  const rows = [shift(1), shift(2), shift(3)];

  it('puts a row in the place of the one with its key and keeps the other objects', () => {
    const changed = shift(2, 9);
    const next = withRowChanges(rows, { rowId, put: [changed] });
    expect(next).toEqual([shift(1), changed, shift(3)]);
    expect(next[0]).toBe(rows[0]);
    expect(rows[1].hours).toBe(8);
  });

  it('adds new rows in the order given, at the end, the start or an index', () => {
    const put = [shift(5), shift(4)];
    expect(ids(withRowChanges(rows, { rowId, put }))).toEqual([1, 2, 3, 5, 4]);
    expect(ids(withRowChanges(rows, { rowId, put, at: 'start' }))).toEqual([5, 4, 1, 2, 3]);
    expect(ids(withRowChanges(rows, { rowId, put, at: 1 }))).toEqual([1, 5, 4, 2, 3]);
    expect(ids(withRowChanges(rows, { rowId, put, at: -4 }))).toEqual([5, 4, 1, 2, 3]);
    expect(ids(withRowChanges(rows, { rowId, put, at: 99 }))).toEqual([1, 2, 3, 5, 4]);
    expect(ids(withRowChanges(rows, { rowId, put, at: NaN }))).toEqual([1, 2, 3, 5, 4]);
  });

  it('removes rows, and counts the index before that', () => {
    expect(ids(withRowChanges(rows, { rowId, remove: [1, 7] }))).toEqual([2, 3]);
    const both = { rowId, put: [shift(4)], remove: [1], at: 2 };
    expect(ids(withRowChanges(rows, both))).toEqual([2, 4, 3]);
  });

  it('removes a row that is also put', () => {
    const both = { rowId, put: [shift(2, 9), shift(4)], remove: [2, 4] };
    expect(ids(withRowChanges(rows, both))).toEqual([1, 3]);
  });

  it('takes the last of two rows with one key, at the place of the first', () => {
    const next = withRowChanges(rows, { rowId, put: [shift(4), shift(5), shift(4, 9)] });
    expect(next.slice(3)).toEqual([shift(4, 9), shift(5)]);
  });

  it('gives the array back when nothing changes', () => {
    expect(withRowChanges(rows, { rowId })).toBe(rows);
    expect(withRowChanges(rows, { rowId, put: [rows[0]], remove: [7] })).toBe(rows);
  });
});
