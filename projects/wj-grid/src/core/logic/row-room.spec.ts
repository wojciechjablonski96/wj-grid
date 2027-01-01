import { type DrawnPlace, type RowRoom, roomFor } from './row-room';

/** Six rows, each as tall as its place says: 2, 3, 4… rem. */
const HEIGHTS = [2, 3, 4, 5, 6, 7];
const offsetOf = (row: number): number => HEIGHTS.slice(0, row).reduce((sum, one) => sum + one, 0);

function room(
  held: number,
  place: DrawnPlace | null,
  goesAlong: readonly number[] = [held],
): RowRoom {
  return roomFor({
    held,
    place,
    offsetOf,
    extentOf: (row) => HEIGHTS[row],
    goesAlong: (row) => goesAlong.includes(row),
  });
}

/** How far each row is drawn from its place. */
const shifts = ({ first, end, shift }: RowRoom): number[] =>
  HEIGHTS.map((_, row) => (row >= first && row < end ? shift : 0));

describe('roomFor (#947, D5)', () => {
  it('moves nothing without a place, and keeps the slot at the held row', () => {
    const none = room(2, null);
    expect(shifts(none)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(none.slot).toEqual({ top: 5, height: 4 });
  });

  it('moves the rows above down by the held one, which goes before them', () => {
    const above = room(3, { kind: 'before', row: 1 });
    expect(shifts(above)).toEqual([0, 5, 5, 0, 0, 0]);
    expect(above.slot).toEqual({ top: 2, height: 5 });
  });

  it('moves the rows below up by the held one, which goes after them', () => {
    const below = room(1, { kind: 'after', row: 3 });
    expect(shifts(below)).toEqual([0, 0, -3, -3, 0, 0]);
    // Rows 0, 2 and 3 are above it.
    expect(below.slot).toEqual({ top: 2 + 4 + 5, height: 3 });
  });

  it('gives the same room before a row and after the one above it', () => {
    expect(room(1, { kind: 'before', row: 4 })).toEqual(room(1, { kind: 'after', row: 3 }));
    expect(room(4, { kind: 'after', row: 1 })).toEqual(room(4, { kind: 'before', row: 2 }));
  });

  it('reaches the ends', () => {
    expect(room(5, { kind: 'before', row: 0 }).slot).toEqual({ top: 0, height: 7 });
    expect(shifts(room(5, { kind: 'before', row: 0 }))).toEqual([7, 7, 7, 7, 7, 0]);
    expect(room(0, { kind: 'after', row: 5 }).slot).toEqual({ top: 25, height: 2 });
    expect(shifts(room(0, { kind: 'after', row: 5 }))).toEqual([0, -2, -2, -2, -2, -2]);
  });

  it.each<[string, DrawnPlace]>([
    ['before the held row', { kind: 'before', row: 2 }],
    ['after it', { kind: 'after', row: 2 }],
    ['before the next one', { kind: 'before', row: 3 }],
    ['after the one above', { kind: 'after', row: 1 }],
  ])('moves nothing when the place is that of the held row: %s', (_, place) => {
    expect(room(2, place)).toEqual(room(2, null));
  });

  it('moves nothing when only rows that go along are in between', () => {
    expect(room(3, { kind: 'after', row: 0 }, [1, 2, 3])).toEqual(room(3, null));
    expect(room(1, { kind: 'before', row: 4 }, [1, 2, 3])).toEqual(room(1, null));
  });

  it('moves the rows that go along with the others when one that stays is in between', () => {
    expect(shifts(room(3, { kind: 'before', row: 0 }, [1, 3]))).toEqual([5, 5, 5, 0, 0, 0]);
  });

  it('leaves the row the held one goes into at its place, and those before it make room', () => {
    const below = room(1, { kind: 'inside', row: 4 });
    expect(shifts(below)).toEqual([0, 0, -3, -3, 0, 0]);
    expect(below.slot).toBeNull();
    const above = room(4, { kind: 'inside', row: 1 });
    expect(shifts(above)).toEqual([0, 0, 6, 6, 0, 0]);
    expect(above.slot).toBeNull();
  });

  it('shows no slot inside a row with nothing between it and the held one', () => {
    const next = room(2, { kind: 'inside', row: 3 });
    expect(shifts(next)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(next.slot).toBeNull();
  });
});
