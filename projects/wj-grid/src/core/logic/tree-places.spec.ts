import { type RowPlace, placeBeside } from './row-places';
import type { TreeRow } from './row-tree';
import { type TreeRowsToPlace, treePlaces } from './tree-places';

/* Where the rows of a tree can go (#289, D10). A row is under the one its name starts with. */

interface Node extends TreeRow<string> {
  readonly parent: Node | null;
  readonly children: Node[];
}

/** `all` are the rows of the tree; `page` those shown on the page, all of them unless given. */
function tree(all: string, moved: string, page = all, held = moved.split(' ')[0]): TreeRowsToPlace {
  const nodes = new Map<string, Node>();
  const roots: Node[] = [];
  for (const key of all.split(' ')) {
    const parent = nodes.get(key.slice(0, -1)) ?? null;
    const node: Node = { key, row: key, parent, children: [] };
    nodes.set(key, node);
    (parent?.children ?? roots).push(node);
  }
  const shown = page.split(' ');
  const goes = (key: string): boolean => moved.split(' ').some((one) => key.startsWith(one));
  const after = all.split(' ').slice(all.split(' ').indexOf(shown.at(-1)!) + 1);
  const next = nodes.get(after.find((key) => !goes(key)) ?? '');
  const heldNode = nodes.get(held)!;
  return {
    rows: shown.map((key) => ({ node: nodes.get(key)!, level: key.length })),
    moved: new Set(moved.split(' ')),
    held: heldNode,
    siblings: heldNode.parent?.children ?? roots,
    next: next ? { node: next, level: next.row.length } : null,
  };
}

const say = ({ kind, anchorKey, side, into }: RowPlace): string => {
  const parent = (into as Node | null)?.key ?? 'top';
  return kind === 'inside'
    ? `in ${parent} after ${String(anchorKey)}`
    : `${side} ${String(anchorKey)} in ${parent}`;
};
const placesOf = (input: TreeRowsToPlace): string[] => (treePlaces(input)?.places ?? []).map(say);
const startOf = (input: TreeRowsToPlace): string => {
  const { places, start } = treePlaces(input)!;
  return say(places[start]);
};

describe('treePlaces (#289, D10)', () => {
  it('goes before each row, inside one that shows none, and after where a level ends', () => {
    expect(placesOf(tree('a a1 a2 b c', 'c'))).toEqual([
      'before a in top',
      'before a1 in a',
      'in a1 after null',
      'before a2 in a',
      'in a2 after null',
      'after a2 in a',
      'before b in top',
      'in b after null',
      'after b in top',
    ]);
  });

  it('ends every level under the last row, from the innermost', () => {
    expect(placesOf(tree('c a a1 a11', 'c')).slice(-4)).toEqual([
      'in a11 after null',
      'after a11 in a1',
      'after a1 in a',
      'after a in top',
    ]);
  });

  it('has no place in what moves, nor under it', () => {
    expect(placesOf(tree('a a1 a11 b', 'a1'))).toEqual([
      'before a in top',
      'in a after null',
      'before b in top',
      'in b after null',
      'after b in top',
    ]);
  });

  it('goes last in a row that is closed', () => {
    expect(placesOf(tree('a a1 a2 b', 'b', 'a b'))).toEqual([
      'before a in top',
      'in a after a2',
      'after a in top',
    ]);
  });

  it.each([
    ['a a1 a2 b', 'a1', 'before a2 in a'],
    ['a a1 a2 b', 'a2', 'after a1 in a'],
    ['a a1 b', 'a1', 'in a after null'],
    ['a a1 b', 'b', 'after a in top'],
    ['a a1 a11 a2', 'a2', 'after a1 in a'],
  ])('starts where the held row is: %s, %s', (all, moved, start) => {
    const input = tree(all, moved);
    expect(startOf(input)).toBe(start);
    expect(treePlaces(input)?.home).toBe(treePlaces(input)?.start);
  });

  it('is at home only when the rows are together under one parent', () => {
    expect(treePlaces(tree('a a1 a2 a3', 'a1 a2'))?.home).toBeGreaterThanOrEqual(0);
    expect(treePlaces(tree('a a1 a2 a3', 'a1 a3'))?.home).toBe(-1);
    expect(treePlaces(tree('a a1 b c', 'a1 b'))?.home).toBe(-1);
  });

  it('keeps to the page when it cuts a parent', () => {
    // The page before has a; that after goes on with a3, or with b.
    expect(placesOf(tree('a a1 a2 a3 b', 'a1', 'a1 a2'))).toEqual([
      'before a2 in a',
      'in a2 after null',
      'after a2 in a',
    ]);
    expect(placesOf(tree('a a1 a2 b', 'a1', 'a1 a2')).slice(-2)).toEqual([
      'after a2 in a',
      'after a in top',
    ]);
  });

  it('goes before the first row of a parent whose rows are on the next page', () => {
    expect(placesOf(tree('b a a1 a2', 'b', 'b a'))).toEqual(['before a in top', 'before a1 in a']);
    const input = tree('a a1 a2 b', 'a1', 'a a1');
    expect(placesOf(input)).toEqual(['before a in top', 'before a2 in a']);
    expect(startOf(input)).toBe('before a2 in a');
    expect(treePlaces(input)?.home).toBe(1);
  });

  it('keeps where the held row is when no place of the page is there', () => {
    const input = tree('a a1 b', 'a1', 'a1 b');
    expect(startOf(input)).toBe('before null in a');
    expect(treePlaces(input)?.home).toBe(0);
  });

  it('is nothing when no row stays', () => {
    expect(treePlaces(tree('a a1 b', 'a b'))).toBeNull();
  });
});

describe('placeBeside in a tree (#289, D10)', () => {
  const at = (
    input: TreeRowsToPlace,
    row: number,
    part: number,
    level: number | null = null,
  ): string => {
    const places = treePlaces(input)!;
    return say(places.places[placeBeside(places, row, { part, level })]);
  };

  it('is inside in the middle half of a row that shows none', () => {
    const input = tree('a a1 b', 'b');
    expect([0.1, 0.4, 0.6, 0.9].map((part) => at(input, 1, part))).toEqual([
      'before a1 in a',
      'in a1 after null',
      'in a1 after null',
      'after a1 in a',
    ]);
  });

  it('is before the first row in the lower half of an open parent', () => {
    expect(at(tree('a a1 b', 'b'), 0, 0.4)).toBe('before a in top');
    expect(at(tree('a a1 b', 'b'), 0, 0.6)).toBe('before a1 in a');
  });

  it('takes the level where several end, or the nearest', () => {
    const input = tree('a a1 a11 b', 'b');
    expect([9, 3, 2, 1, 0].map((level) => at(input, 2, 0.9, level))).toEqual([
      'after a11 in a1',
      'after a11 in a1',
      'after a1 in a',
      'after a in top',
      'after a in top',
    ]);
    expect(at(input, 2, 0.5, 1)).toBe('in a11 after null');
  });

  it('reaches the level of the next row, which is the place before it', () => {
    const input = tree('a a1 a11 b c', 'c');
    expect([3, 2, 1].map((level) => at(input, 2, 0.9, level))).toEqual([
      'after a11 in a1',
      'after a1 in a',
      'before b in top',
    ]);
    expect(at(tree('a a1 b', 'a1'), 1, 0.5, 1)).toBe('before b in top');
  });

  it('takes the level on both sides of a line', () => {
    const input = tree('a a1 a11 b c', 'c');
    expect([null, 3, 2, 1].map((level) => at(input, 3, 0.1, level))).toEqual([
      'before b in top',
      'after a11 in a1',
      'after a1 in a',
      'before b in top',
    ]);
  });

  it('goes deeper from where the held row is', () => {
    const input = tree('a a1 a11 a2', 'a2');
    expect([null, 2, 3, 4].map((level) => at(input, 3, 0.5, level))).toEqual([
      'after a1 in a',
      'after a1 in a',
      'after a11 in a1',
      'in a11 after null',
    ]);
    expect(at(tree('a b c', 'b'), 1, 0.5, 2)).toBe('in a after null');
    expect(at(tree('a b c', 'b'), 1, 0.5, 1)).toBe('before c in top');
  });

  it('takes a last row out of its parent from where it is', () => {
    const input = tree('a a1 a2 b', 'a2');
    expect(at(input, 2, 0.5, 2)).toBe('after a1 in a');
    expect(at(tree('a a1 a2', 'a2'), 2, 0.5, 1)).toBe('after a in top');
    expect(at(tree('a a1', 'a1'), 1, 0.5, 1)).toBe('after a in top');
  });
});
