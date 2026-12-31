import type { PivotQuestion, SentPivot } from '../contracts/remote-port';
import { GroupRow, groupPath } from '../logic/group-rows';
import { pivotColumnId } from '../logic/pivot-ids';
import type { WjGridGroupStep } from '../model/wj-grid-remote';
import type { WjGridPivotGroup, WjGridPivotPage } from '../model/wj-grid-remote-pivot';
import { NO_PATH, type PlacedCell, cellsByPath, keysOf, totalsById } from './pivot-cells';
import type { PivotWarnings } from './pivot-warnings';
import { hasList, knownCount } from './remote-answer';

/** The columns of a pivot, made of the answer for all the rows (#889, D3). */
export interface PivotColumns extends Pick<SentPivot, 'pathCount' | 'roots' | 'total'> {
  /** The ids of the columns under each path, one for each value; those of the totals too. */
  readonly idsByPath: ReadonlyMap<string, readonly string[]>;
}

const NO_ROWS: WjGridPivotGroup = { key: null, count: 0, totals: [], cells: [] };

/** Checks the answer for all the rows, and makes the columns of it. */
export function readPivotColumns(
  answer: WjGridPivotPage,
  question: PivotQuestion,
  warnings: PivotWarnings,
): PivotColumns {
  const all = allRowsOf(answer);
  const count = countOf(all);
  const cells = cellsByPath(all, question.columns);
  const paths = pathsOf(cells);
  // Each row has a path, though its keys may be `null`.
  const areLeftOut = question.columns.length > 0 && count > 0 && cells.size === 0;
  const pathCount = areLeftOut ? pathCountOf(answer, question) : paths.size;
  const shown = pathCount > question.maxPaths ? new Map<string, GroupRow<unknown>>() : paths;
  warnOfOuterPaths(shown, cells, warnings);
  const idsByPath = new Map(
    [NO_PATH, ...shown.keys()].map((path) => [path, idsUnder(path, question)]),
  );
  const totals = totalsById(all.totals, cells, idsByPath);
  const facts = { count, label: null, totals, isComplete: true };
  return {
    roots: [...shown.values()].filter(({ parent }) => parent === null),
    pathCount,
    total: new GroupRow<unknown>({ path: NO_PATH }, '', null, null, [], facts),
    idsByPath,
  };
}

function allRowsOf(answer: WjGridPivotPage): WjGridPivotGroup {
  if (!hasList(answer, 'groups')) {
    throw new TypeError('`loadPivot` did not answer with `groups`');
  }
  const { groups } = answer;
  if (groups.length > 1) {
    throw new Error(
      `\`loadPivot\` answered with ${groups.length} groups for \`columnId: null\`: ` +
        'it must be one group of all the rows, or none without rows',
    );
  }
  return groups.length === 1 ? groups[0] : NO_ROWS;
}

/** Without it a server that has rows would look like one that has none. */
function countOf(all: WjGridPivotGroup): number {
  const count = knownCount(all.count, 'loadPivot', 'count');
  if (count === undefined) {
    throw new TypeError('`loadPivot` answered for all the rows without a `count`');
  }
  return count;
}

/** How many paths there are, when a server left them out. */
function pathCountOf(answer: WjGridPivotPage, { maxPaths }: PivotQuestion): number {
  const count = knownCount(answer.pathCount, 'loadPivot', 'pathCount');
  if (count === undefined) {
    throw new Error('`loadPivot` answered for all the rows with neither `cells` nor `pathCount`');
  }
  if (count <= maxPaths) {
    throw new Error(
      `\`loadPivot\` left out the \`cells\` of ${count} paths, and \`maxPaths\` is ${maxPaths}`,
    );
  }
  return count;
}

/** A group for each path and for those around it, by path, in the order of the cells. */
function pathsOf(cells: ReadonlyMap<string, PlacedCell>): ReadonlyMap<string, GroupRow<unknown>> {
  const paths = new Map<string, GroupRow<unknown>>();
  const innerOf = new Map<GroupRow<unknown>, GroupRow<unknown>[]>();
  const pathFor = (steps: readonly WjGridGroupStep[]): GroupRow<unknown> => {
    const path = groupPath(steps);
    const known = paths.get(path);
    if (known) {
      return known;
    }
    const outer = steps.length > 1 ? pathFor(steps.slice(0, -1)) : null;
    const { columnId, key } = steps[steps.length - 1];
    const label = cells.get(path)?.label ?? null;
    // Totals, though none: without them its rows would say what it is.
    const facts = { count: 0, label, totals: {}, isComplete: true };
    const made = new GroupRow<unknown>({ path }, columnId, key, outer, [], facts);
    const inner: GroupRow<unknown>[] = [];
    made.groups = inner;
    innerOf.set(made, inner);
    paths.set(path, made);
    if (outer) {
      innerOf.get(outer)!.push(made);
    }
    return made;
  };
  cells.forEach(({ steps }) => pathFor(steps));
  return paths;
}

function idsUnder(path: string, { values }: PivotQuestion): readonly string[] {
  return values.map(({ columnId, chosen }) => pivotColumnId(path, columnId, chosen));
}

function warnOfOuterPaths(
  shown: ReadonlyMap<string, GroupRow<unknown>>,
  cells: ReadonlyMap<string, PlacedCell>,
  warnings: PivotWarnings,
): void {
  const missing = [...shown.values()].find(({ key }) => !cells.has(key.path));
  if (missing) {
    warnings.warn('noOuterCell', keysOf({ steps: stepsTo(missing) }));
  }
}

function stepsTo({ parent, columnId, valueKey }: GroupRow<unknown>): readonly WjGridGroupStep[] {
  return [...(parent ? stepsTo(parent) : []), { columnId, key: valueKey }];
}
