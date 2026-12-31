import { rowTree, treeLinks } from '../logic/row-tree';
import { ReadTree } from './read-tree';

/*
 * The rows of a tree that came in any order are those of the whole tree (#885, D4, D5). What a user
 * sees of it is in `wj-grid-remote-tree.spec.ts`.
 */

interface Item {
  readonly id: number;
  readonly parentId: number | null;
}

const keyOf = ({ id }: Item): number => id;
const parentOf = ({ parentId }: Item): number | null => parentId;

/** Numbers from 0 to 1 that look random, and are the same for the same seed. */
function randomFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

/** A tree whose rows are in no order: a parent may come after those below it. */
function randomTree(size: number, random: () => number): readonly Item[] {
  const items = Array.from({ length: size }, (_, id): Item => {
    const isTop = id === 0 || random() < 0.2;
    return { id, parentId: isTop ? null : Math.floor(random() * id) };
  });
  return shuffled(items, random);
}

function shuffled<T>(list: readonly T[], random: () => number): readonly T[] {
  return list
    .map((entry) => ({ entry, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ entry }) => entry);
}

/** The rows in the order of `rowTree`, each with its parent. */
function wholeTree(items: readonly Item[]): readonly string[] {
  const { roots } = rowTree(items, keyOf, treeLinks(items, keyOf, parentOf));
  const inOrder: string[] = [];
  const next = [...roots].reverse();
  while (next.length > 0) {
    const { row, children } = next.pop()!;
    inOrder.push(`${row.id}<${row.parentId}`);
    next.push(...[...children].reverse());
  }
  return inOrder;
}

const childrenOf = (items: readonly Item[], parent: number | null): readonly Item[] =>
  items.filter(({ parentId }) => parentId === parent);

/** A tree that reads `items`, of which only the top is there. */
function treeOf(items: readonly Item[]): { tree: ReadTree<Item>; warnings: string[] } {
  const warnings: string[] = [];
  const tree = new ReadTree<Item>({
    keyOf,
    parentOf,
    childCount: ({ id }) => childrenOf(items, id).length,
    matches: () => true,
    warn: (about) => warnings.push(about),
  });
  showTop(tree, childrenOf(items, null));
  return { tree, warnings };
}

function showTop(tree: ReadTree<Item>, top: readonly Item[]): void {
  tree.show({ shown: { entries: top, blocks: 1, total: top.length, hasEnded: true }, kept: [] });
}

/** Reads one more block of any row that has more, until none has. */
function openAll(tree: ReadTree<Item>, items: readonly Item[], random: () => number): void {
  const left = new Map(items.map(({ id }) => [id, childrenOf(items, id)]));
  for (;;) {
    const here = tree.toSent().rows.filter(({ id }) => left.get(id)!.length > 0);
    if (here.length === 0) {
      return;
    }
    const { id } = here[Math.floor(random() * here.length)];
    const rows = left.get(id)!;
    const size = 1 + Math.floor(random() * 4);
    tree.add(id, rows.slice(0, size), rows.length);
    left.set(id, rows.slice(size));
  }
}

const sentBy = (tree: ReadTree<Item>): readonly string[] => {
  const { rows, links } = tree.toSent();
  return rows.map(({ id }) => `${id}<${links.parents.get(id)}`);
};

describe('ReadTree', () => {
  const seeds = Array.from({ length: 25 }, (_, index) => index + 1);

  it.each(seeds)('gives the whole tree once all of it came, in any order (%i)', (seed) => {
    const random = randomFrom(seed);
    const items = randomTree(60, random);
    const { tree, warnings } = treeOf(items);
    openAll(tree, items, random);
    expect(sentBy(tree)).toEqual(wholeTree(items));
    expect([...tree.takeNews()].sort()).toEqual(items.map(keyOf).sort());
    expect(warnings).toEqual([]);
  });

  it.each(seeds)('puts each row under its parent when many move at once (%i)', (seed) => {
    const random = randomFrom(seed);
    const items = randomTree(60, random);
    const { tree, warnings } = treeOf(items);
    openAll(tree, items, random);
    // Another tree of the same rows: many turn round.
    const names = shuffled(items.map(keyOf), random);
    const moved = randomTree(60, random).map(({ id, parentId }): Item => ({
      id: names[id],
      parentId: parentId === null ? null : names[parentId],
    }));
    tree.change(moved);
    const parents = [...tree.toSent().links.parents];
    expect(new Map(parents)).toEqual(new Map(moved.map((row) => [row.id, row.parentId])));
    expect(warnings).toEqual([]);
  });

  it('holds a chain of parents that is longer than the stack', () => {
    const items = Array.from({ length: 20_000 }, (_, id): Item => ({
      id,
      parentId: id === 0 ? null : id - 1,
    }));
    const tree = new ReadTree<Item>({
      keyOf,
      parentOf,
      childCount: () => true,
      matches: () => true,
      warn: () => undefined,
    });
    showTop(tree, [items[0]]);
    tree.change(items);
    expect(tree.toSent().rows).toHaveLength(items.length);
    expect(tree.isIn(items.length - 1, 0)).toBe(true);
    showTop(tree, []);
    expect(tree.toSent().rows).toEqual([]);
    expect(tree.hasContent(5)).toBe(false);
  });
});
