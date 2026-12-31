import { treeLinks } from '../logic/row-tree';

/** A row of a tree, and the key of the one it is under; `null` at the top. */
export interface PlacedRow<T> {
  readonly row: T;
  readonly parent: unknown;
}

/** What the grid knows of the rows that an app gives. */
export interface TreeRowKeys<T> {
  keyOf(row: T): unknown;
  /** The id of the parent that a row names. */
  parentOf(row: T): unknown;
  /** Whether an id that is not of a row here means the top. */
  isTop(id: unknown): boolean;
}

/** The rows of a tree after a change of the app (#885, D5). */
export interface ChangedTree<T> {
  /** The rows that are left, by key, in the order the app gave them. */
  readonly rows: ReadonlyMap<unknown, PlacedRow<T>>;
  /** Whether parents went round in a circle, so that nothing was moved. */
  readonly isCircular: boolean;
  /** Whether a new row names a parent that is not here. */
  readonly hasLostRows: boolean;
}

type Places<T> = Map<unknown, PlacedRow<T>>;

/** The parent of a row that is in no place that is here. */
const NOWHERE = Symbol('nowhere');

/** Puts each row that changed under the parent it names; the change is looked at as a whole. */
export function changedTree<T>(
  before: ReadonlyMap<unknown, PlacedRow<T>>,
  after: readonly T[],
  keys: TreeRowKeys<T>,
): ChangedTree<T> {
  const wanted = placesWanted(before, after, keys);
  const circles = rowsInCircles(wanted);
  const places = circles.size === 0 ? wanted : withoutMoves(wanted, before, circles);
  const rows = thoseHere(places);
  const hasLostRows = [...places.keys()].some(
    (key) => !rows.has(key) && !before.has(key) && !circles.has(key),
  );
  return { rows, isCircular: circles.size > 0, hasLostRows };
}

/** Each row where it says, circles too; one that names the parent it named before stays. */
function placesWanted<T>(
  before: ReadonlyMap<unknown, PlacedRow<T>>,
  after: readonly T[],
  { keyOf, parentOf, isTop }: TreeRowKeys<T>,
): Places<T> {
  const keys = new Set(after.map(keyOf));
  const placeOf = (id: unknown): unknown => {
    if (id === null || keys.has(id)) {
      return id;
    }
    return isTop(id) ? null : NOWHERE;
  };
  const places: Places<T> = new Map();
  for (const row of after) {
    const key = keyOf(row);
    const old = before.get(key);
    const named = parentOf(row) ?? null;
    const isStill = old !== undefined && named === (parentOf(old.row) ?? null);
    // Of rows with one key, the first counts.
    if (!places.has(key)) {
      places.set(key, { row, parent: isStill ? old.parent : placeOf(named) });
    }
  }
  return places;
}

function rowsInCircles<T>(places: Places<T>): ReadonlySet<unknown> {
  const parentOf = (key: unknown): unknown => places.get(key)?.parent;
  const { circular } = treeLinks([...places.keys()], (key) => key, parentOf);
  const members = new Set<unknown>();
  for (const first of circular) {
    for (let key = first; !members.has(key); key = parentOf(key)) {
      members.add(key);
    }
  }
  return members;
}

/** The rows from before where they were, and the new ones that are in no circle. */
function withoutMoves<T>(
  places: Places<T>,
  before: ReadonlyMap<unknown, PlacedRow<T>>,
  circles: ReadonlySet<unknown>,
): Places<T> {
  return new Map(
    [...places].map(([key, { row, parent }]) => {
      const old = before.get(key);
      const newParent = circles.has(key) ? NOWHERE : parent;
      return [key, { row, parent: old ? old.parent : newParent }];
    }),
  );
}

/** The rows that are at the top, or below one that is. */
function thoseHere<T>(places: Places<T>): Places<T> {
  const isHere = new Map<unknown, boolean>([[null, true]]);
  for (const start of places.keys()) {
    const walked: unknown[] = [];
    let key = start;
    while (!isHere.has(key) && places.has(key)) {
      walked.push(key);
      key = places.get(key)!.parent;
    }
    const isReached = isHere.get(key) ?? false;
    walked.forEach((one) => isHere.set(one, isReached));
  }
  return new Map([...places].filter(([key]) => isHere.get(key)));
}

/** The rows of each parent: first those that were under it before, then those that come. */
export function rowsByParent<T>(
  rows: ReadonlyMap<unknown, PlacedRow<T>>,
  before: ReadonlyMap<unknown, PlacedRow<T>>,
): ReadonlyMap<unknown, readonly T[]> {
  const isStill = ([key, { parent }]: [unknown, PlacedRow<T>]): boolean =>
    before.get(key)?.parent === parent;
  const placed = [...rows];
  const come = placed.filter((entry) => !isStill(entry));
  const byParent = new Map<unknown, T[]>();
  for (const [, { row, parent }] of [...placed.filter(isStill), ...come]) {
    const siblings = byParent.get(parent) ?? [];
    siblings.push(row);
    byParent.set(parent, siblings);
  }
  return byParent;
}
