import { groupPath } from '../logic/group-rows';
import type { WjGridGroupStep } from '../model/wj-grid-remote';
import type { WjGridPivotCell, WjGridPivotGroup } from '../model/wj-grid-remote-pivot';

/** The path of the totals that are of no column field. */
export const NO_PATH = groupPath([]);

/** A cell of a group, with its place among the columns. */
export interface PlacedCell {
  readonly steps: readonly WjGridGroupStep[];
  readonly label: string | null;
  readonly totals: readonly unknown[];
}

/** A key as the ids have it: a database may send `2025` for `"2025"` (#889, D2). */
export function keyOf(key: unknown): string | null {
  return key === null || key === undefined ? null : String(key as string | number | boolean);
}

/** Whether a group came with its cells, which are none when all are blank. */
export function hasCells({ cells }: WjGridPivotGroup): boolean {
  return cells !== null && cells !== undefined;
}

/**
 * The cells of a group by path. An empty path and one that is too long have no effect, and the first
 * of two equal ones counts (#889, D2).
 */
export function cellsByPath(
  group: WjGridPivotGroup,
  columnIds: readonly string[],
): ReadonlyMap<string, PlacedCell> {
  const cells = new Map<string, PlacedCell>();
  for (const cell of listOf(group.cells, 'cells')) {
    const placed = placedCell(cell, columnIds);
    const path = groupPath(placed.steps);
    const isInPlace = path !== NO_PATH && cell.path.length <= columnIds.length;
    if (isInPlace && !cells.has(path)) {
      cells.set(path, placed);
    }
  }
  return cells;
}

/** The totals of a group and of its cells, by the ids of the columns that show them. */
export function totalsById(
  totals: readonly unknown[],
  cells: ReadonlyMap<string, PlacedCell>,
  idsByPath: ReadonlyMap<string, readonly string[]>,
): Readonly<Record<string, unknown>> {
  const all: Record<string, unknown> = {};
  const add = (path: string, own: readonly unknown[]): void => {
    const ids = idsByPath.get(path) ?? [];
    ids.slice(0, own.length).forEach((id, index) => (all[id] = own[index]));
  };
  add(NO_PATH, listOf(totals, 'totals'));
  cells.forEach((cell, path) => add(path, cell.totals));
  return all;
}

/** The keys of a path, for a warning. */
export function keysOf({ steps }: Pick<PlacedCell, 'steps'>): string {
  return JSON.stringify(steps.map(({ key }) => key));
}

function placedCell(
  { path, label, totals }: WjGridPivotCell,
  columnIds: readonly string[],
): PlacedCell {
  if (!path) {
    throw new TypeError('`loadPivot` answered with a cell that has no `path`');
  }
  const steps = listOf(path, 'path')
    .slice(0, columnIds.length)
    .map((key, index) => ({ columnId: columnIds[index], key: keyOf(key) }));
  return { steps, label: label ?? null, totals: listOf(totals, 'totals') };
}

/** What a server sent as a list, which it may have left out. */
function listOf<V>(sent: readonly V[] | null | undefined, name: string): readonly V[] {
  const list = sent ?? [];
  if (!Array.isArray(list)) {
    throw new TypeError(`\`loadPivot\` answered with \`${name}\` that is not a list`);
  }
  return list;
}
