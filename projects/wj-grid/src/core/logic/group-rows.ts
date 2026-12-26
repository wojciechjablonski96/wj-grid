import { GroupFooter } from './group-footer';
import { type SortSpec, sortRows } from './sort-rows';

/** What tells a group from the others: one object for each path, so it never equals a `rowId`. */
export interface GroupKey {
  /** The JSON of the column id and value key of each group around it, the outermost first. */
  readonly path: string;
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
export class GroupRow<T> {
  /** Inner groups in their order; none in the innermost ones. */
  groups: readonly GroupRow<T>[] = [];

  constructor(
    readonly key: GroupKey,
    /** The column whose value the rows share. */
    readonly columnId: string,
    /** That value, as `valueKeyOf` gives it. */
    readonly valueKey: string | null,
    readonly parent: GroupRow<T> | null,
    /** At least one, in the order of the sort, those of inner groups too. */
    readonly rows: readonly T[],
  ) {}

  /** From 1, for the outermost groups. */
  get level(): number {
    return this.parent === null ? 1 : this.parent.level + 1;
  }
}

/** A row the grid adds for a group. */
export type GroupItem<T> = GroupRow<T> | GroupFooter<T>;

/** A row as displayed: one of the app, or one of a group. */
export type DataItem<T> = T | GroupItem<T>;

/** Whether a displayed row is one of the app. */
export function isAppRow<T>(item: DataItem<T>): item is T {
  return !(item instanceof GroupRow || item instanceof GroupFooter);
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
  /** The column id and the value key of each group from the outermost to `parent`. */
  readonly steps: readonly (readonly [string, string | null])[];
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
    const path = [...steps, [level.columnId, valueKey] as const];
    const key = keyFor(JSON.stringify(path));
    const group = new GroupRow(key, level.columnId, valueKey, parent, own);
    if (inner.length > 0) {
      group.groups = groupsIn({ rows: own, parent: group, steps: path }, inner, keyFor);
    }
    return group;
  });
  return sortRows(groups, level.order);
}

/** The rows shown: each group, and when it is open what is in it, then its footer if it has one. */
export function shownItems<T>(
  groups: readonly GroupRow<T>[],
  isOpen: (group: GroupRow<T>) => boolean,
  footerOf: (group: GroupRow<T>) => GroupFooter<T> | null = () => null,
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
    const footer = footerOf(group);
    if (footer) {
      items.push(footer);
    }
  };
  groups.forEach(add);
  return items;
}
