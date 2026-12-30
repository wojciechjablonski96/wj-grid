import { chooserTree } from '../logic/chooser-tree';
import type { MoveUnit } from '../logic/column-moves';
import type { ListPlace } from './column-list-drag';
import {
  type MeasuredPlace,
  type RowHeights,
  columnsOf,
  leadOf,
  measurePlaces,
  nearestPlace,
} from './list-places';

/* Where a unit starts and ends in each of its places (#858, D3). A column is 40 high, a heading 30. */

type Groups = Readonly<Record<string, readonly string[]>>;

const COLUMN = 40;
const HEADING = 30;

/** Every gap between the other columns as a place, as an owner whose groups may be split gives. */
function placesOf(order: string, moving: string, groups: Groups): ListPlace[] {
  const chains = new Map(Object.entries(groups));
  const others = [...order].filter((id) => !moving.includes(id));
  return [...others, null].map((_, gap) => {
    const ids = [...others.slice(0, gap), ...moving, ...others.slice(gap)];
    const isOwn = ids.join('') === order;
    const target =
      gap === 0
        ? { anchorId: others[0], side: 'before' as const }
        : { anchorId: others[gap - 1], side: 'after' as const };
    return { target: isOwn ? null : target, tree: chooserTree(ids, chains, new Map()) };
  });
}

function heightsOf(order: string, groups: Groups): RowHeights {
  return {
    columns: new Map([...order].map((id) => [id, COLUMN])),
    groups: new Map(
      Object.values(groups)
        .flat()
        .map((id) => [id, HEADING]),
    ),
  };
}

function ownOf<P extends ListPlace>(places: readonly P[]): P {
  return places.find(({ target }) => target === null)!;
}

/** The measured places of `moving`, and what holds it from the start. */
function measure(order: string, moving: string, groups: Groups = {}, unit?: MoveUnit): Measured {
  const places = placesOf(order, moving, groups);
  const heights = heightsOf(order, groups);
  const unitIds = new Set(moving);
  const measured = measurePlaces(places, unitIds, heights)!;
  const held = unit ?? { kind: 'column', id: moving };
  return {
    places: measured,
    own: ownOf(measured),
    lead: leadOf(ownOf(places), unitIds, held, heights),
  };
}

interface Measured {
  readonly places: readonly MeasuredPlace[];
  readonly own: MeasuredPlace;
  readonly lead: number;
}

const starts = ({ places }: Measured): number[] => places.map(({ start }) => start);
const lengths = ({ places }: Measured): number[] => places.map(({ start, end }) => end - start);

describe('columnsOf (#858)', () => {
  const [own] = placesOf('abc', '', { b: ['g', 'i'], c: ['g'] });

  it('is the column itself, or those of the run that holds the origin', () => {
    expect([...columnsOf({ kind: 'column', id: 'b' }, own.tree)]).toEqual(['b']);
    expect([...columnsOf({ kind: 'group', groupId: 'g', originId: 'c' }, own.tree)]).toEqual([
      'b',
      'c',
    ]);
    expect([...columnsOf({ kind: 'group', groupId: 'i', originId: 'b' }, own.tree)]).toEqual(['b']);
  });

  it('is that run alone when the group is split', () => {
    const [split] = placesOf('axb', '', { a: ['g'], b: ['g'] });

    expect([...columnsOf({ kind: 'group', groupId: 'g', originId: 'b' }, split.tree)]).toEqual([
      'b',
    ]);
  });
});

describe('measurePlaces (#858, D3)', () => {
  it('adds up the rows above a column', () => {
    const measured = measure('abc', 'b');

    expect(starts(measured)).toEqual([0, 40, 80]);
    expect(lengths(measured)).toEqual([40, 40, 40]);
    expect(measured.own.start).toBe(40);
    expect(measured.places.map(({ listHeight }) => listHeight)).toEqual([120, 120, 120]);
  });

  it('starts a whole group at its heading', () => {
    const measured = measure('xaby', 'ab', { a: ['g'], b: ['g'] });

    expect(starts(measured)).toEqual([0, 40, 80]);
    expect(lengths(measured)).toEqual([110, 110, 110]);
  });

  it('counts the heading that a column gets outside its group', () => {
    const measured = measure('abx', 'b', { a: ['g'], b: ['g'] });

    // In the group it is under the heading that it shares; after x it has one of its own.
    expect(starts(measured)).toEqual([30, 70, 110]);
    expect(lengths(measured)).toEqual([40, 40, 70]);
    expect(measured.places.map(({ listHeight }) => listHeight)).toEqual([150, 150, 180]);
  });

  it('starts a group that joins another run of it at its first column', () => {
    const measured = measure('axb', 'b', { a: ['g'], b: ['g'] });

    expect(starts(measured)).toEqual([30, 70, 110]);
    expect(lengths(measured)).toEqual([40, 40, 70]);
  });

  it('is null when a row has no height yet', () => {
    const places = placesOf('abc', 'b', { c: ['g'] });
    const { columns, groups } = heightsOf('abc', { c: ['g'] });

    expect(measurePlaces(places, new Set('b'), { columns: new Map(), groups })).toBeNull();
    expect(measurePlaces(places, new Set('b'), { columns, groups: new Map() })).toBeNull();
  });
});

describe('leadOf (#858, D3)', () => {
  it('is 0 for a column with others in its group, and for a group held by its heading', () => {
    expect(measure('abx', 'b', { a: ['g'], b: ['g'] }).lead).toBe(0);
    expect(
      measure('abx', 'ab', { a: ['g'], b: ['g'] }, { kind: 'group', groupId: 'g', originId: 'a' })
        .lead,
    ).toBe(0);
  });

  it('is the heading of a column alone in its group, all of them when nested', () => {
    expect(measure('xa', 'a', { a: ['g'] }).lead).toBe(HEADING);
    expect(measure('xa', 'a', { a: ['g', 'i'] }).lead).toBe(2 * HEADING);
  });

  it('is the outer heading for a group alone in its group', () => {
    const unit: MoveUnit = { kind: 'group', groupId: 'i', originId: 'a' };

    expect(measure('xab', 'ab', { a: ['g', 'i'], b: ['g', 'i'] }, unit).lead).toBe(HEADING);
  });
});

describe('nearestPlace (#858, D3)', () => {
  /** The place, as its index, for a unit whose pressed row is moved by `by` px. */
  function indexAfter(measured: Measured, by: number): number {
    const { places, own } = measured;
    return places.indexOf(nearestPlace(places, own.start + by));
  }

  it('changes after half of the next row', () => {
    const measured = measure('abc', 'b');

    expect([-41, -21, -19, 0, 19, 21, 400].map((by) => indexAfter(measured, by))).toEqual([
      0, 0, 1, 1, 1, 2, 2,
    ]);
  });

  it('keeps the own place on a tie, else takes the first', () => {
    const measured = measure('abcd', 'b');

    expect(indexAfter(measured, 20)).toBe(1);
    expect(indexAfter(measured, 60)).toBe(2);
  });

  it('moves a tall group down by one after half of the next row', () => {
    const measured = measure('abcx', 'abc', { a: ['g'], b: ['g'], c: ['g'] });

    expect(indexAfter(measured, 19)).toBe(0);
    expect(indexAfter(measured, 21)).toBe(1);
  });

  it('takes a column through a group that it splits, and out where that joins again', () => {
    const measured = measure('xabcy', 'x', { a: ['g'], b: ['g'], c: ['g'] });

    // Before the heading, then after a, b and c: the split puts a heading under x, not over it.
    expect(starts(measured)).toEqual([0, 70, 110, 150, 190]);
    expect([0, 36, 91, 131, 171].map((by) => indexAfter(measured, by))).toEqual([0, 1, 2, 3, 4]);
  });

  it('gives the last place to a column that leaves its group', () => {
    const measured = measure('abx', 'b', { a: ['g'], b: ['g'] });

    expect(indexAfter(measured, 19)).toBe(1);
    expect(indexAfter(measured, 21)).toBe(2);
  });
});
