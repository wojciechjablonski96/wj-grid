import { type RowsToPlace, isAtHome, placeBeside, rowPlaces } from './row-places';

/* Where the rows of a page can go (#289, D5). */

const toPlace = (keys: string, moved: string, held = moved[0]): RowsToPlace => ({
  keys: Array.from(keys),
  moved: new Set(moved),
  held,
});

function placesOf(keys: string, moved: string, held?: string): string[] {
  const { places = [] } = rowPlaces(toPlace(keys, moved, held)) ?? {};
  return places.map(({ side, anchorKey }) => `${side} ${String(anchorKey)}`);
}

describe('rowPlaces (#289, D5)', () => {
  it('has a place between the rows that stay, next to the one the held row was seen to reach', () => {
    expect(placesOf('abcd', 'b')).toEqual(['before a', 'after a', 'after c', 'after d']);
    expect(placesOf('abcd', 'a')).toEqual(['before b', 'after b', 'after c', 'after d']);
    expect(placesOf('abcd', 'd')).toEqual(['before a', 'before b', 'before c', 'after c']);
  });

  it('goes by the held row when several move', () => {
    expect(placesOf('abcde', 'ad', 'd')).toEqual(['before b', 'before c', 'after c', 'after e']);
    expect(placesOf('abcde', 'ad', 'a')).toEqual(['before b', 'after b', 'after c', 'after e']);
  });

  it('starts at the place of the held row', () => {
    expect(rowPlaces(toPlace('abcd', 'a'))?.start).toBe(0);
    expect(rowPlaces(toPlace('abcde', 'ad', 'd'))?.start).toBe(2);
    expect(rowPlaces(toPlace('abcd', 'd'))?.start).toBe(3);
  });

  it('is nothing when no row stays, or the held row is gone', () => {
    expect(rowPlaces(toPlace('ab', 'ab'))).toBeNull();
    expect(rowPlaces(toPlace('ab', 'x'))).toBeNull();
  });
});

describe('placeBeside (#289, D6)', () => {
  it('is before or after a row that stays, and the gap of one that moves', () => {
    const places = rowPlaces(toPlace('abcd', 'b'))!;
    expect([0, 1, 2, 3].map((row) => placeBeside(places, row, 'upper'))).toEqual([0, 1, 1, 2]);
    expect([0, 1, 2, 3].map((row) => placeBeside(places, row, 'lower'))).toEqual([1, 1, 2, 3]);
  });
});

describe('isAtHome (#289, D1)', () => {
  it('is the place of rows that are together', () => {
    expect(isAtHome(toPlace('abcd', 'bc'), 1)).toBe(true);
    expect(isAtHome(toPlace('abcd', 'bc'), 2)).toBe(false);
    expect(isAtHome(toPlace('abcd', 'bd'), 1)).toBe(false);
  });
});
