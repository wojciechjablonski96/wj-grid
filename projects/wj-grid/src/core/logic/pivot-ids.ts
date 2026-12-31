import type { WjGridGroupStep } from '../model/wj-grid-remote';

/* The ids of the columns that a pivot makes. Saved views have them: their form stays (#888, D5). */

const START = 'pivot:';

/** What the id of a made column says. */
export interface PivotColumnParts {
  /** The path of the column, the outermost step first; empty for a total of the rows. */
  readonly steps: readonly WjGridGroupStep[];
  /** The column of the value; `null` for the number of rows. */
  readonly columnId: string | null;
  /** The total as people chose it; `null` for that of the column. */
  readonly aggregate: string | null;
}

/** The id of the column with a value of a pivot, under a path as `groupPath` writes it. */
export function pivotColumnId(
  path: string,
  columnId: string | null,
  aggregate: string | null,
): string {
  return `${START}[${path},${JSON.stringify(columnId)},${JSON.stringify(aggregate)}]`;
}

/** The id of the group of columns under a path. */
export function pivotGroupId(path: string): string {
  return START + path;
}

/** Reads what {@link pivotColumnId} wrote; `null` for any other id, as of a view changed by hand. */
export function readPivotColumnId(id: string): PivotColumnParts | null {
  const parts = id.startsWith(START) ? parsed(id.slice(START.length)) : null;
  if (!Array.isArray(parts) || parts.length !== 3) {
    return null;
  }
  const [steps, columnId, aggregate] = parts as readonly unknown[];
  if (!areSteps(steps) || !isTextOrNull(columnId) || !isTextOrNull(aggregate)) {
    return null;
  }
  return { steps: steps.map(([column, key]) => ({ columnId: column, key })), columnId, aggregate };
}

function parsed(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function areSteps(value: unknown): value is readonly (readonly [string, string | null])[] {
  return Array.isArray(value) && value.every(isStep);
}

function isStep(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'string' &&
    isTextOrNull(value[1])
  );
}

function isTextOrNull(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}
