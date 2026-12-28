import type { WjGridPin } from '../model/wj-grid-column-base';
import { ChooserNode, chooserTree } from './chooser-tree';

/** A compact view of the tree: `a`, or `g(a b)` for a run of group g. */
function show(nodes: readonly ChooserNode[]): string {
  return nodes
    .map((node) => (node.kind === 'column' ? node.id : `${node.groupId}(${show(node.children)})`))
    .join(' ');
}

function chainsOf(entries: Record<string, string[]>): ReadonlyMap<string, readonly string[]> {
  return new Map(Object.entries(entries));
}

const NO_SIDES = new Map<string, WjGridPin>();

describe('chooserTree (#450, D1, D2)', () => {
  it('lists columns in no group as they are', () => {
    expect(show(chooserTree(['a', 'b'], chainsOf({}), NO_SIDES))).toBe('a b');
  });

  it('gathers adjacent columns of a group into one run, with its first column as origin', () => {
    const tree = chooserTree(['a', 'b', 'c'], chainsOf({ b: ['g'], c: ['g'] }), NO_SIDES);

    expect(show(tree)).toBe('a g(b c)');
    expect(tree[1]).toMatchObject({ kind: 'group', originId: 'b', depth: 0 });
  });

  it('nests inner groups, with their depth', () => {
    const chains = chainsOf({ a: ['outer', 'inner'], b: ['outer', 'inner'], c: ['outer'] });
    const tree = chooserTree(['a', 'b', 'c'], chains, NO_SIDES);

    expect(show(tree)).toBe('outer(inner(a b) c)');
    const outer = tree[0] as Extract<ChooserNode, { kind: 'group' }>;
    expect(outer.children[0]).toMatchObject({ groupId: 'inner', originId: 'a', depth: 1 });
  });

  it('gives a group split by another column one run per place', () => {
    const tree = chooserTree(['a', 'x', 'b'], chainsOf({ a: ['g'], b: ['g'] }), NO_SIDES);

    expect(show(tree)).toBe('g(a) x g(b)');
  });

  it('ends every run at a change of pin side', () => {
    const sides = new Map<string, WjGridPin>([['a', 'start']]);
    const tree = chooserTree(['a', 'b'], chainsOf({ a: ['outer', 'g'], b: ['outer', 'g'] }), sides);

    expect(show(tree)).toBe('outer(g(a)) outer(g(b))');
  });

  it('closes an inner run and keeps the outer one between two inner groups', () => {
    const chains = chainsOf({ a: ['o', 'i1'], b: ['o', 'i2'] });

    expect(show(chooserTree(['a', 'b'], chains, NO_SIDES))).toBe('o(i1(a) i2(b))');
  });
});
