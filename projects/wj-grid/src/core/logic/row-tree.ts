/*
 * Rows in a tree (#286, D2 to D4), in three steps: the structure, of all the rows; what the
 * filters leave of it; the rows shown, by what is open. Nothing here is recursive: a chain of
 * parents may be longer than the stack.
 */

/** Where a row is among those with the same parent, from 1, and how deep that is. */
export interface TreePlace {
  readonly level: number;
  /** `null` for the last one of a number that is not known. */
  readonly position: number | null;
  /** How many there are with the same parent; `null` when a server did not say (#785, D11). */
  readonly count: number | null;
}

/** A row with those directly under it. */
export interface TreeRow<T> {
  readonly key: unknown;
  readonly row: T;
  readonly parent: TreeRow<T> | null;
  /** In the order of the sort. */
  readonly children: readonly TreeRow<T>[];
}

/** The parent of each row, by keys. */
export interface TreeLinks {
  /** `null` for a row at the top. */
  readonly parents: ReadonlyMap<unknown, unknown>;
  /** The rows whose own parent is below them: they are at the top. */
  readonly circular: readonly unknown[];
}

export interface RowTree<T> {
  /** The rows at the top. */
  readonly roots: readonly TreeRow<T>[];
  readonly byKey: ReadonlyMap<unknown, TreeRow<T>>;
}

/**
 * The rows shown, and for each its place and what is under it. `G` is what stands for rows that are
 * not here: it is among the rows and among the nodes.
 */
export interface ShownTree<T, G = never> {
  readonly rows: readonly (T | G)[];
  readonly nodes: readonly (TreeRow<T> | G)[];
  readonly places: readonly TreePlace[];
}

/** What is not here of a tree whose rows a server gives (#885). */
export interface TreeRest<T, G> {
  /** What stands for the missing rows under one, after those that are here; `null` for none. */
  gapOf(node: TreeRow<T>): G | null;
  /** How many rows are under one, or at the top for `null`; `null` when that is not known. */
  sizeOf(parent: TreeRow<T> | null): number | null;
}

/**
 * Who is under whom, from `rows` as the app gives them, so that a sort changes nothing. A parent
 * that is not there leaves its rows at the top. Of parents that go round, so does the first.
 */
export function treeLinks<T>(
  rows: readonly T[],
  keyOf: (row: T) => unknown,
  parentOf: (row: T) => unknown,
): TreeLinks {
  const parents = new Map<unknown, unknown>();
  for (const row of rows) {
    const key = keyOf(row);
    if (!parents.has(key)) {
      parents.set(key, parentOf(row) ?? null);
    }
  }
  parents.forEach((parent, key) => {
    if (!parents.has(parent)) {
      parents.set(key, null);
    }
  });
  const circular = firstOfCircles(parents);
  circular.forEach((key) => parents.set(key, null));
  return { parents, circular };
}

/** Of each circle of parents its first row; the keys of `parents` are in the order of the rows. */
function firstOfCircles(parents: ReadonlyMap<unknown, unknown>): readonly unknown[] {
  /** For each row passed, the row the walk started from. */
  const walks = new Map<unknown, unknown>();
  const metAgain: unknown[] = [];
  for (const start of parents.keys()) {
    let key: unknown = start;
    while (key !== null && !walks.has(key)) {
      walks.set(key, start);
      key = parents.get(key);
    }
    if (key !== null && walks.get(key) === start) {
      metAgain.push(key);
    }
  }
  if (metAgain.length === 0) {
    return [];
  }
  const order = new Map([...parents.keys()].map((key, index) => [key, index]));
  return metAgain.map((key) => {
    let first = key;
    for (let other = parents.get(key); other !== key; other = parents.get(other)) {
      first = order.get(other)! < order.get(first)! ? other : first;
    }
    return first;
  });
}

/** The tree of all the rows, those with the same parent in the order of `rows`. */
export function rowTree<T>(
  rows: readonly T[],
  keyOf: (row: T) => unknown,
  { parents }: TreeLinks,
): RowTree<T> {
  interface Node extends TreeRow<T> {
    parent: Node | null;
    readonly children: Node[];
  }
  const nodes = rows.map((row): Node => ({ key: keyOf(row), row, parent: null, children: [] }));
  const byKey = new Map<unknown, Node>();
  for (const node of nodes) {
    // Of rows with one key, the first has the children.
    if (!byKey.has(node.key)) {
      byKey.set(node.key, node);
    }
  }
  const roots: Node[] = [];
  for (const node of nodes) {
    const parent = byKey.get(parents.get(node.key)) ?? null;
    node.parent = parent;
    (parent?.children ?? roots).push(node);
  }
  return { roots, byKey };
}

/** The rows that match and those above them; the others are left out (D3). */
export function matchesAndAbove<T>(
  tree: RowTree<T>,
  matching: readonly unknown[],
): ReadonlySet<TreeRow<T>> {
  const kept = new Set<TreeRow<T>>();
  for (const key of matching) {
    let node = tree.byKey.get(key) ?? null;
    while (node !== null && !kept.has(node)) {
      kept.add(node);
      node = node.parent;
    }
  }
  return kept;
}

/** The rows with one parent, while they are walked. */
interface Siblings<T, G> {
  readonly nodes: readonly TreeRow<T>[];
  readonly gap: G | null;
  readonly count: number | null;
  next: number;
}

/** The rows shown: each, and when it is open those under it. Without `rest` all of them are here. */
export function shownTree<T, G = never>(
  roots: readonly TreeRow<T>[],
  childrenOf: (node: TreeRow<T>) => readonly TreeRow<T>[],
  isOpen: (node: TreeRow<T>) => boolean,
  rest?: TreeRest<T, G>,
): ShownTree<T, G> {
  const rows: (T | G)[] = [];
  const nodes: (TreeRow<T> | G)[] = [];
  const places: TreePlace[] = [];
  const countOf = (parent: TreeRow<T> | null, under: readonly TreeRow<T>[]): number | null =>
    rest ? rest.sizeOf(parent) : under.length;
  /** The rows being walked, the outermost first. */
  const around: Siblings<T, G>[] = [
    { nodes: roots, gap: null, count: countOf(null, roots), next: 0 },
  ];
  while (around.length > 0) {
    const level = around.length;
    const siblings = around[level - 1];
    const node = siblings.nodes[siblings.next++];
    const place = { level, position: siblings.next, count: siblings.count };
    if (node === undefined) {
      around.pop();
      if (siblings.gap !== null) {
        rows.push(siblings.gap);
        nodes.push(siblings.gap);
        places.push(place);
      }
      continue;
    }
    rows.push(node.row);
    nodes.push(node);
    places.push(place);
    const under = childrenOf(node);
    const gap = rest?.gapOf(node) ?? null;
    if ((under.length > 0 || gap !== null) && isOpen(node)) {
      around.push({ nodes: under, gap, count: countOf(node, under), next: 0 });
    }
  }
  return { rows, nodes, places };
}

/** Of the closed rows around `node`, the outermost; `null` when all are open. */
export function closedAround<T>(
  node: TreeRow<T>,
  isOpen: (node: TreeRow<T>) => boolean,
): TreeRow<T> | null {
  let closed: TreeRow<T> | null = null;
  for (let above = node.parent; above !== null; above = above.parent) {
    closed = isOpen(above) ? closed : above;
  }
  return closed;
}
