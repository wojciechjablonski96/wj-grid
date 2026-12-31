import type { WjGridGroupStep } from '../model/wj-grid-remote';
import { type GroupFacts, type GroupKey, GroupRow, groupPath } from './group-rows';

/** A group as a server sent it. With the changes since, its count is in {@link SentGroups.counts}. */
export class SentGroup {
  /** Its path among all the groups. */
  readonly path: string;

  constructor(
    /** Itself, after the groups around it. */
    readonly steps: readonly WjGridGroupStep[],
    readonly count: number,
    readonly label: string | null,
    readonly totals: Readonly<Record<string, unknown>>,
  ) {
    this.path = groupPath(steps);
  }
}

/** What was read of a group, or of the whole grid. */
export interface GroupContent {
  /** The groups in it; none in an innermost group, which has rows. */
  readonly groups: readonly SentGroup[];
  /** How many blocks were read. */
  readonly blocks: number;
  /** How many entries the server has, when it says so. */
  readonly total: number | undefined;
  /** Whether everything was read. */
  readonly hasEnded: boolean;
  /** Whether it is from before a reload; the counts are newer (#785, D8). */
  readonly isOld: boolean;
}

/** Where the grid has a loaded row, as paths of innermost groups. */
export interface RowPlace {
  /** The group that has it: the one it was asked for, or that a change brought it to. */
  readonly group: string;
  /** The path that its values gave when it came there: a server may group in another way. */
  readonly cameWith: string;
  /** The path that its values give now. */
  readonly now: string;
}

/** The groups that a server sent, and what was read of them (#785, D3). */
export interface SentGroups {
  /** The columns they are grouped by, the outermost first. */
  readonly columnIds: readonly string[];
  /** Whether they are of a pivot: the innermost ones are whole, and have no rows (#889, D8). */
  readonly isPivot: boolean;
  readonly outermost: GroupContent;
  /** What was read of each group, by path; nothing for one that nothing was read of. */
  readonly contents: ReadonlyMap<string, GroupContent>;
  /** The rows of each group, by path, with the changes since the server said so. */
  readonly counts: ReadonlyMap<string, number>;
  /** By row key. */
  readonly places: ReadonlyMap<unknown, RowPlace>;
}

/** How {@link placeInGroups} reads a row. */
export interface PlacedRowReads<T> {
  readonly rowKey: (row: T) => unknown;
  /** The path of the innermost group that the values of a row give. */
  readonly pathOf: (row: T) => string;
  readonly keyFor: (path: string) => GroupKey;
}

/** The groups with their loaded rows, and what does not fit. */
export interface PlacedGroups<T> {
  readonly groups: readonly GroupRow<T>[];
  /** The rows whose group is not there: they are not shown. */
  readonly strays: readonly T[];
  /** A row whose values give another group than the server's; for the dev warning. */
  readonly differing: T | undefined;
}

/**
 * The groups of a server with the loaded rows in them, in the order of `rows` (#785, D3). A row is
 * in the group it was asked for while its values give the path they gave then. When they give
 * another one, as in a draft, it goes after the rows of that group; if that group is not there it
 * stays where it is. A group that the server sent twice is there once.
 */
export function placeInGroups<T>(
  sent: SentGroups,
  rows: readonly T[],
  reads: PlacedRowReads<T>,
): PlacedGroups<T> {
  const { rowsByGroup, changes, strays, differing } = placeRows(sent, rows, reads);
  const seen = new Set<string>();
  const gather = (group: SentGroup): GatheredGroup<T> | null => {
    if (seen.has(group.path)) {
      return null;
    }
    seen.add(group.path);
    const isInnermost = group.steps.length === sent.columnIds.length;
    if (isInnermost && sent.isPivot) {
      const count = sent.counts.get(group.path) ?? 0;
      return { group, inner: [], rows: [], count, isOld: false, isComplete: true };
    }
    const content = sent.contents.get(group.path);
    const inner = isInnermost ? [] : gatherAll(content?.groups ?? []);
    const own = isInnermost
      ? (rowsByGroup.get(group.path) ?? [])
      : inner.flatMap((one) => one.rows);
    const isOld = (content?.isOld ?? false) || inner.some((one) => one.isOld);
    const hasEnded = !isOld && (content?.hasEnded ?? false);
    if (hasEnded && own.length === 0 && inner.length === 0) {
      return null;
    }
    const known = (sent.counts.get(group.path) ?? 0) + (changes.get(group.path) ?? 0);
    return {
      group,
      inner,
      rows: own,
      count: countOf(known, own.length, { isOld, isAll: isInnermost && hasEnded }),
      isOld,
      isComplete: hasEnded && inner.every((one) => one.isComplete),
    };
  };
  const gatherAll = (groups: readonly SentGroup[]): readonly GatheredGroup<T>[] =>
    groups.map(gather).filter((one) => one !== null);
  const groups = gatherAll(sent.outermost.groups).map((one) => toGroupRow(one, null, reads.keyFor));
  return { groups, strays, differing };
}

/** How many rows a group has: what the server says of it, unless the rows here know better. */
function countOf(
  known: number,
  loaded: number,
  { isOld, isAll }: { readonly isOld: boolean; readonly isAll: boolean },
): number {
  if (isOld) {
    return known;
  }
  return isAll ? loaded : Math.max(known, loaded);
}

/** The paths of a group and of those around it, the outermost first. */
export function pathsAround(path: string): readonly string[] {
  const steps = JSON.parse(path) as readonly unknown[];
  return steps.map((_, index) => JSON.stringify(steps.slice(0, index + 1)));
}

/** The group a row counts for, also while that group is not there and the row is shown elsewhere. */
export function countedIn(place: RowPlace, ownPath: string): string {
  return ownPath === place.cameWith ? place.group : ownPath;
}

/** A group with its rows, before the rows around it are known. */
interface GatheredGroup<T> {
  readonly group: SentGroup;
  readonly inner: readonly GatheredGroup<T>[];
  readonly rows: readonly T[];
  readonly count: number;
  /** Whether something in it is from before a reload. */
  readonly isOld: boolean;
  readonly isComplete: boolean;
}

function toGroupRow<T>(
  { group, inner, rows, count, isComplete }: GatheredGroup<T>,
  parent: GroupRow<T> | null,
  keyFor: (path: string) => GroupKey,
): GroupRow<T> {
  const { columnId, key } = group.steps[group.steps.length - 1];
  const facts: GroupFacts = { count, label: group.label, totals: group.totals, isComplete };
  const row = new GroupRow(keyFor(group.path), columnId, key, parent, rows, facts);
  row.groups = inner.map((one) => toGroupRow(one, row, keyFor));
  return row;
}

/** The loaded rows by the group they are shown in, and the counts that drafts change. */
interface PlacedRows<T> {
  readonly rowsByGroup: ReadonlyMap<string, readonly T[]>;
  /** What the drafts add to the count of each group. */
  readonly changes: ReadonlyMap<string, number>;
  readonly strays: readonly T[];
  readonly differing: T | undefined;
}

function placeRows<T>(
  { counts, places }: SentGroups,
  rows: readonly T[],
  { rowKey, pathOf }: PlacedRowReads<T>,
): PlacedRows<T> {
  const rowsByGroup = new Map<string, T[]>();
  const changes = new Map<string, number>();
  const strays: T[] = [];
  const arrivals: { path: string; row: T }[] = [];
  let differing: T | undefined;
  for (const row of rows) {
    const own = pathOf(row);
    const place = places.get(rowKey(row)) ?? { group: own, cameWith: own, now: own };
    const goal = countedIn(place, own);
    if (own !== place.now) {
      addToAll(changes, countedIn(place, place.now), -1);
      addToAll(changes, goal, 1);
    }
    if (place.group !== place.cameWith) {
      differing ??= row;
    }
    if (goal !== place.group && counts.has(goal)) {
      arrivals.push({ path: goal, row });
    } else if (counts.has(place.group)) {
      addTo(rowsByGroup, place.group, row);
    } else {
      strays.push(row);
    }
  }
  arrivals.forEach(({ path, row }) => addTo(rowsByGroup, path, row));
  return { rowsByGroup, changes, strays, differing };
}

/** Adds to the count of a group and of those around it. */
export function addToAll(counts: Map<string, number>, path: string, added: number): void {
  for (const around of pathsAround(path)) {
    counts.set(around, (counts.get(around) ?? 0) + added);
  }
}

function addTo<T>(rowsByGroup: Map<string, T[]>, path: string, row: T): void {
  const rows = rowsByGroup.get(path);
  if (rows) {
    rows.push(row);
  } else {
    rowsByGroup.set(path, [row]);
  }
}
