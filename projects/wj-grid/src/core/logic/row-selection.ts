/*
 * The rules of row selection (#275) on row keys. Keys are compared as a `Set` does: a text or a
 * number by its value, an object by identity.
 */

/** Whether two lists hold the same keys in the same order. */
export function areSameKeys(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a === b || (a.length === b.length && a.every((key, index) => key === b[index]));
}

/** The keys between two of the rows shown, both included; none when either is not shown. */
export function rangeBetween(
  shown: readonly unknown[],
  from: unknown,
  to: unknown,
): readonly unknown[] {
  const start = shown.indexOf(from);
  const end = shown.indexOf(to);
  if (start < 0 || end < 0) {
    return [];
  }
  return shown.slice(Math.min(start, end), Math.max(start, end) + 1);
}

/** `base` and the keys of `range` it does not have, each once. */
export function withRange(base: readonly unknown[], range: readonly unknown[]): readonly unknown[] {
  return [...new Set([...base, ...range])];
}

/**
 * Every view row selected, or none of them if they all were; other keys stay (#275, D5), but for
 * what goes with those unselected: in a tree, the rows above them (#286, D9).
 */
export function toggleAll(
  keys: readonly unknown[],
  viewKeys: readonly unknown[],
  goingWith: (unselected: readonly unknown[]) => ReadonlySet<unknown> = (all) => new Set(all),
): readonly unknown[] {
  if (viewKeys.length === 0) {
    return keys;
  }
  const selected = new Set(keys);
  if (viewKeys.some((key) => !selected.has(key))) {
    return withRange(keys, viewKeys);
  }
  const unselected = goingWith(viewKeys);
  return keys.filter((key) => !unselected.has(key));
}
