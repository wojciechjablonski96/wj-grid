import type { TreeRow } from './row-tree';

/*
 * What selecting a row of a tree selects (#286, D9). Nothing here is recursive, as in
 * `row-tree.ts`.
 */

/** Each of `rows` followed by all those under it, so that a parent comes before its children. */
export function withDescendants<T>(rows: readonly TreeRow<T>[]): readonly TreeRow<T>[] {
  const found: TreeRow<T>[] = [];
  const left = [...rows].reverse();
  while (left.length > 0) {
    const node = left.pop()!;
    found.push(node);
    for (let index = node.children.length - 1; index >= 0; index--) {
      left.push(node.children[index]);
    }
  }
  return found;
}

/**
 * Those of `keys` that are among `rows`, or under one by the parents that are known. These may go
 * round in a circle, as each is from when its row last came.
 */
export function keysUnder(
  keys: readonly unknown[],
  rows: ReadonlySet<unknown>,
  parentOf: (key: unknown) => unknown,
): readonly unknown[] {
  return keys.filter((key) => {
    const passed = new Set<unknown>();
    let at = key;
    while (at !== undefined && !rows.has(at) && !passed.has(at)) {
      passed.add(at);
      at = parentOf(at);
    }
    return rows.has(at);
  });
}

/**
 * How many rows at any depth under each row are counted, by its key; a row without any is left
 * out. One pass over `rows`, where a parent comes before its children.
 */
export function countsUnder<T>(
  rows: readonly TreeRow<T>[],
  isCounted: (key: unknown) => boolean,
): ReadonlyMap<unknown, number> {
  const counts = new Map<unknown, number>();
  for (let index = rows.length - 1; index >= 0; index--) {
    const { key, parent } = rows[index];
    const count = (counts.get(key) ?? 0) + (isCounted(key) ? 1 : 0);
    if (parent !== null && count > 0) {
      counts.set(parent.key, (counts.get(parent.key) ?? 0) + count);
    }
  }
  return counts;
}
