import { rowTree, treeLinks } from './row-tree';
import { countsUnder, withDescendants } from './tree-selection';

/* 1 > (2 > 3, 4), 5; the rows come in no order. */
const PARENTS: Readonly<Record<number, number>> = { 3: 2, 2: 1, 4: 1 };
const KEYS = [3, 5, 2, 1, 4];

const treeOf = (keys: readonly number[], parentOf: (key: number) => number | undefined) =>
  rowTree(
    keys,
    (key) => key,
    treeLinks(keys, (key) => key, parentOf),
  );
const tree = treeOf(KEYS, (key) => PARENTS[key]);

describe('withDescendants (#286, D9)', () => {
  it('is a row and all those under it, in the order shown', () => {
    const keys = withDescendants([tree.byKey.get(1)!]).map(({ key }) => key);
    expect(keys).toEqual([1, 2, 3, 4]);
  });

  it('follows a chain longer than the stack', () => {
    const chain = Array.from({ length: 20_000 }, (_, index) => index);
    const deep = treeOf(chain, (key) => (key === 0 ? undefined : key - 1));
    expect(withDescendants(deep.roots)).toHaveLength(20_000);
  });
});

describe('countsUnder (#286, D9)', () => {
  it('counts the rows that pass under each row, not the row itself', () => {
    const all = countsUnder(withDescendants(tree.roots), () => true);
    expect([1, 2, 3, 4, 5].map((key) => all.get(key) ?? 0)).toEqual([3, 1, 0, 0, 0]);
    const odd = countsUnder(withDescendants(tree.roots), (key) => key === 3);
    expect([1, 2, 3, 4, 5].map((key) => odd.get(key) ?? 0)).toEqual([1, 1, 0, 0, 0]);
  });
});
