import type { WjGridGroupStep } from '../model/wj-grid-remote';
import { GroupEnd } from './group-end';
import { type SortSpec, sortRows } from './sort-rows';

/** What tells a group from the others: one object for each path, so it never equals a `rowId`. */
export interface GroupKey {
  /** The JSON of the column id and value key of each group around it, the outermost first. */
  readonly path: string;
}

/** The path of the last of these groups, each in the one before (#285, D2). */
export function groupPath(steps: readonly WjGridGroupStep[]): string {
  return JSON.stringify(steps.map(({ columnId, key }) => [columnId, key]));
}

/** What a server says of a group, and what the grid knows by its rows without one (#785, D3). */
export interface GroupFacts {
  /** The rows in it, also those that are not loaded. */
  readonly count: number;
  /** What the user reads; `null` when the grid makes it from the value. */
  readonly label: string | null;
  /** By column id; `null` when the grid makes them from the rows. */
  readonly totals: Readonly<Record<string, unknown>> | null;
  /** Whether all its rows are loaded. */
  readonly isComplete: boolean;
}

/** A column to group by. */
export interface GroupLevel<T> {
  readonly columnId: string;
  /** What the rows of a group share; `null` for a blank. */
  keyOf(row: T): string | null;
  /** How the groups of this level are ordered; at least one. */
  readonly order: readonly SortSpec<GroupRow<T>>[];
}

/** The rows that share the value of a column, and the groups in it (#285, D2). */
export class GroupRow<T> implements GroupFacts {
  readonly count: number;
  readonly label: string | null;
  readonly totals: Readonly<Record<string, unknown>> | null;
  readonly isComplete: boolean;

  /** Inner groups in their order; none in the innermost ones. */
  groups: readonly GroupRow<T>[] = [];

  constructor(
    readonly key: GroupKey,
    /** The column whose value the rows share. */
    readonly columnId: string,
    /** That value, as `valueKeyOf` gives it. */
    readonly valueKey: string | null,
    readonly parent: GroupRow<T> | null,
    /**
     * In the order of the sort, those of inner groups too: at least one, but with a server only
     * those that are loaded, maybe none.
     */
    readonly rows: readonly T[],
    /** What a server says of it; else it follows from the rows. */
    sent?: GroupFacts,
  ) {
    const facts = sent ?? factsOf(rows);
    this.count = facts.count;
    this.label = facts.label;
    this.totals = facts.totals;
    this.isComplete = facts.isComplete;
  }

  /** From 1, for the outermost groups. */
  get level(): number {
    return this.parent === null ? 1 : this.parent.level + 1;
  }
}

/** Of a group whose rows are all here. */
function factsOf(rows: readonly unknown[]): GroupFacts {
  return { count: rows.length, label: null, totals: null, isComplete: true };
}

/** A row the grid adds for a group. */
export type GroupItem<T> = GroupRow<T> | GroupEnd<T>;

/** A row as displayed: one of the app, or one of a group. */
export type DataItem<T> = T | GroupItem<T>;

/** Whether a displayed row is one of the app. */
export function isAppRow<T>(item: DataItem<T>): item is T {
  return !(item instanceof GroupRow || item instanceof GroupEnd);
}

/** The app's rows among the displayed ones: those of closed groups are not there. */
export function appRowsOf<T>(items: readonly DataItem<T>[]): readonly T[] {
  return items.filter((item) => isAppRow(item));
}

/** The outermost groups of the rows, with the others in them; `levels` has at least one. */
export function groupRows<T>(
  rows: readonly T[],
  levels: readonly GroupLevel<T>[],
  keyFor: (path: string) => GroupKey,
): readonly GroupRow<T>[] {
  return groupsIn({ rows, parent: null, steps: [] }, levels, keyFor);
}

/** Rows to group, and the group they are in. */
interface GroupScope<T> {
  readonly rows: readonly T[];
  readonly parent: GroupRow<T> | null;
  /** Each group from the outermost to `parent`. */
  readonly steps: readonly WjGridGroupStep[];
}

function groupsIn<T>(
  { rows, parent, steps }: GroupScope<T>,
  [level, ...inner]: readonly GroupLevel<T>[],
  keyFor: (path: string) => GroupKey,
): readonly GroupRow<T>[] {
  const rowsByValue = new Map<string | null, T[]>();
  for (const row of rows) {
    const valueKey = level.keyOf(row);
    const sameValue = rowsByValue.get(valueKey);
    if (sameValue) {
      sameValue.push(row);
    } else {
      rowsByValue.set(valueKey, [row]);
    }
  }
  const groups = [...rowsByValue].map(([valueKey, own]) => {
    const path = [...steps, { columnId: level.columnId, key: valueKey }];
    const key = keyFor(groupPath(path));
    const group = new GroupRow(key, level.columnId, valueKey, parent, own);
    if (inner.length > 0) {
      group.groups = groupsIn({ rows: own, parent: group, steps: path }, inner, keyFor);
    }
    return group;
  });
  return sortRows(groups, level.order);
}

/** The rows shown: each group, and when it is open what is in it, then the rows at its end. */
export function shownItems<T>(
  groups: readonly GroupRow<T>[],
  isOpen: (group: GroupRow<T>) => boolean,
  endsOf: (group: GroupRow<T>) => readonly GroupEnd<T>[] = () => [],
): readonly DataItem<T>[] {
  const items: DataItem<T>[] = [];
  const add = (group: GroupRow<T>): void => {
    items.push(group);
    if (!isOpen(group)) {
      return;
    }
    if (group.groups.length > 0) {
      group.groups.forEach(add);
    } else {
      // No spread: a group may have more rows than a call takes arguments.
      group.rows.forEach((row) => items.push(row));
    }
    items.push(...endsOf(group));
  };
  groups.forEach(add);
  return items;
}
