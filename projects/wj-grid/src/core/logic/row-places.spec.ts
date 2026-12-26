import { type PlaceRow, type RowPlace, type RowsToPlace, rowPlaces } from './row-places';

/* Where the rows of a page can go (#289, D5 and D9). */

const flat = (keys: string, moved: string, held = moved[0]): RowsToPlace => ({
  rows: Array.from(keys, (key) => ({ key, kind: 'row', group: null, level: 0 })),
  moved: new Set(moved),
  held,
  anchorIn: () => null,
});

/**
 * Rows in groups: "X:ab" is an open group with two rows, "X*z" a closed one whose last row is z, "X="
 * its totals, "x+" an open group of small groups, "x=" its totals. `closedTo` are the groups the moved
 * rows may not go to.
 */
function grouped(page: string, moved: string, closedTo = ''): RowsToPlace {
  const rows = page.split(' ').flatMap((part): PlaceRow[] => {
    const group = part[0];
    const level = page.includes('+') && group >= 'A' && group <= 'Z' ? 2 : 1;
    if (part[1] === ':') {
      const own = Array.from(part.slice(2), (key): PlaceRow => ({
        key,
        kind: 'row',
        group,
        level: 0,
      }));
      return [{ key: group, kind: 'group', group, level }, ...own];
    }
    if (part[1] === '+') {
      return [{ key: group, kind: 'group', group, level }];
    }
    return [{ key: group + part[1], kind: part[1] === '*' ? 'closed' : 'footer', group, level }];
  });
  const closed = new Map(page.split(' ').map((part) => [part[0], part.at(-1)!]));
  return {
    rows,
    moved: new Set(moved),
    held: moved[0],
    anchorIn: (group) => (closedTo.includes(String(group)) ? null : closed.get(String(group))!),
  };
}

const say = ({ kind, anchorKey, side }: RowPlace): string =>
  kind === 'inside' ? `inside ${side} ${String(anchorKey)}` : `${side} ${String(anchorKey)}`;
const placesOf = (input: RowsToPlace): string[] => (rowPlaces(input)?.places ?? []).map(say);

describe('rowPlaces (#289, D5)', () => {
  it('goes before the rows above, and after those below', () => {
    expect(placesOf(flat('abcd', 'b'))).toEqual(['before a', 'after a', 'after c', 'after d']);
    expect(rowPlaces(flat('abcd', 'b'))?.start).toBe(1);
  });

  it('starts before the next row for the first one', () => {
    expect(placesOf(flat('abc', 'a'))).toEqual(['before b', 'after b', 'after c']);
  });

  it('leaves the moved rows out', () => {
    expect(placesOf(flat('abcde', 'da'))).toEqual(['before b', 'before c', 'after c', 'after e']);
    expect(rowPlaces(flat('abcde', 'da'))?.start).toBe(2);
  });

  it('has none when no row stays, or the held one is gone', () => {
    expect(rowPlaces(flat('ab', 'ab'))).toBeNull();
    expect(rowPlaces(flat('ab', 'x'))).toBeNull();
  });

  it('gives each row its sides, and one that moves the gap it is in', () => {
    const { upper, lower } = rowPlaces(flat('abcd', 'b'))!;
    expect(upper).toEqual([0, 1, 1, 2]);
    expect(lower).toEqual([1, 1, 2, 3]);
  });
});

describe('rowPlaces in groups (#289, D9)', () => {
  it('has the places of each group, next to its own rows', () => {
    const input = grouped('X:ab Y:cd Z:e', 'c');
    expect(placesOf(input)).toEqual([
      'before a',
      'before b',
      'after b',
      'before d',
      'after d',
      'before e',
      'after e',
    ]);
    expect(rowPlaces(input)?.start).toBe(3);
  });

  it('gives a group row the first place of its group, and its totals the last', () => {
    const { upper, lower } = rowPlaces(grouped('X:ab X= Y:cd Y=', 'c'))!;
    expect(upper).toEqual([0, 0, 1, 2, 3, 3, 3, 4]);
    expect(lower).toEqual([0, 1, 2, 2, 3, 3, 4, 4]);
  });

  it('has one place in a closed group, after its last row', () => {
    const input = grouped('X*z Y:cd', 'c');
    expect(placesOf(input)).toEqual(['inside after z', 'before d', 'after d']);
    expect(rowPlaces(input)?.places[0].key).toBe('X*');
  });

  it('has none in a group the rows may not go to', () => {
    const input = grouped('X:ab Y:cd Z*z', 'c', 'XZ');
    expect(placesOf(input)).toEqual(['before d', 'after d']);
    expect(rowPlaces(input)?.upper).toEqual([-1, -1, -1, 0, 0, 0, -1]);
  });

  it('gives an outer group the first and the last place there is in it', () => {
    const { places, upper } = rowPlaces(grouped('m+ X:a Y:b Z:c m= n+ V:d n=', 'd', 'XZ'))!;
    expect(places.map(say)).toEqual(['before b', 'after b', 'before null']);
    // m X a Y b Z c m= n V d n=
    expect(upper).toEqual([0, -1, -1, 0, 0, -1, -1, 1, 2, 2, 2, 2]);
  });

  it('gives nothing to an outer group without a place', () => {
    const { upper } = rowPlaces(grouped('m+ X:a m= n+ V:de', 'd', 'X'))!;
    expect(upper).toEqual([-1, -1, -1, -1, 0, 0, 0, 0]);
  });

  it('keeps to the page when it starts or ends within a group', () => {
    const input = grouped('X:ab X= Y:cd', 'c');
    const cut = { ...input, rows: input.rows.slice(2, -1) };
    // b X= Y c, with d on the next page.
    expect(placesOf(cut)).toEqual(['before b', 'after b', 'before null']);
    expect(rowPlaces(cut)?.upper).toEqual([0, 1, 2, 2]);
  });

  it('keeps where the held row is when its group has no other', () => {
    const input = grouped('X:ab Y:c', 'c');
    expect(placesOf(input)).toEqual(['before a', 'before b', 'after b', 'before null']);
    expect(rowPlaces(input)?.start).toBe(3);
    expect(rowPlaces(grouped('X:ab Y:c', 'c', 'X'))).toBeNull();
  });
});

describe('rowPlaces for rows of another grid (#289, D11)', () => {
  const fromElsewhere = (input: RowsToPlace): RowsToPlace => ({
    ...input,
    moved: new Set(),
    held: undefined,
  });

  it('has every place, and none where they are', () => {
    const input = fromElsewhere(flat('ab', ''));
    expect(placesOf(input)).toEqual(['before a', 'after a', 'after b']);
    expect(rowPlaces(input)).toMatchObject({ start: -1, home: -1 });
  });

  it('has none when no group takes them', () => {
    expect(placesOf(fromElsewhere(grouped('X:ab Y*c', '', 'X')))).toEqual(['inside after c']);
    expect(rowPlaces(fromElsewhere(grouped('X:ab Y*c', '', 'XY')))).toBeNull();
  });
});

describe('the home of the moved rows (#289, D1)', () => {
  const isHome = (input: RowsToPlace, index: number): boolean => rowPlaces(input)?.home === index;

  it('is the place of rows that are together', () => {
    expect(isHome(flat('abcd', 'bc'), 1)).toBe(true);
    expect(isHome(flat('abcd', 'bc'), 2)).toBe(false);
    expect(isHome(flat('abcd', 'bd'), 1)).toBe(false);
  });

  it('is not that of rows of which one is in a closed group', () => {
    expect(isHome(grouped('X*a Z:ef', 'fa'), 2)).toBe(false);
  });

  it('is not the end of the group before', () => {
    const input = grouped('X:ab Y:cd', 'c');
    expect(isHome(input, 2)).toBe(false);
    expect(isHome(input, 3)).toBe(true);
    expect(isHome(grouped('X:ab Y:c', 'c'), 3)).toBe(true);
  });
});
