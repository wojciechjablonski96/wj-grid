import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { ownValue } from './own-value';

/**
 * Why a declared column is not shown: the grid is too narrow for it, the user hid it, or its
 * group is in the state that hides it (#264, D5).
 */
export type HiddenReason = 'space' | 'user' | 'collapsed';

/**
 * The hidden columns and why, at a grid `widthRem` wide. The always-shown column is never
 * hidden. The reasons are checked in a fixed order (D5): a `hideBelow` wider than the grid, then
 * the user's choice (a `hideable` column, through `visibility`, else its declared `visible`),
 * then the state of its group, from `collapse`, which holds only the groups that collapse
 * applies to ({@link collapseStates}).
 */
export function hiddenReasons<T>(
  columns: readonly WjGridColumnBase<T>[],
  alwaysShown: string | undefined,
  visibility: Readonly<Record<string, boolean>>,
  widthRem: number,
  collapse: ReadonlyMap<string, boolean> = new Map(),
): ReadonlyMap<string, HiddenReason> {
  const reasons = new Map<string, HiddenReason>();
  for (const column of columns) {
    const reason =
      column.id === alwaysShown ? null : reasonOf(column, visibility, widthRem, collapse);
    if (reason) {
      reasons.set(column.id, reason);
    }
  }
  return reasons;
}

function reasonOf<T>(
  column: WjGridColumnBase<T>,
  visibility: Readonly<Record<string, boolean>>,
  widthRem: number,
  collapse: ReadonlyMap<string, boolean>,
): HiddenReason | null {
  if (widthRem < (column.hideBelow ?? 0)) {
    return 'space';
  }
  if (isHiddenByUser(column, visibility)) {
    return 'user';
  }
  return isCollapsedAway(column, collapse) ? 'collapsed' : null;
}

/**
 * Its group's state hides the column (#264, PR 2): collapse applies to the group, and the
 * column's `showWhen` does not match the state. The always-shown column is the caller's to skip.
 */
export function isCollapsedAway<T>(
  column: WjGridColumnBase<T>,
  collapse: ReadonlyMap<string, boolean>,
): boolean {
  const isOpen = column.columnGroup === undefined ? undefined : collapse.get(column.columnGroup);
  return isOpen !== undefined && !showsWhen(column, isOpen);
}

/** The user hid the column: only a `hideable` one, through `visibility`, else its `visible`. */
function isHiddenByUser<T>(
  column: WjGridColumnBase<T>,
  visibility: Readonly<Record<string, boolean>>,
): boolean {
  return (
    column.hideable === true &&
    (ownValue(visibility, column.id) ?? column.visible ?? true) === false
  );
}

/**
 * The columns the quick filter reads (#274, D3): all but those the user hid and those that opt
 * out. Not those `hideBelow` or a closed group hides: a search finds the same rows at any width.
 */
export function searchedColumns<Column extends WjGridColumnBase<never>>(
  columns: readonly Column[],
  alwaysShown: string | undefined,
  visibility: Readonly<Record<string, boolean>>,
): readonly Column[] {
  return columns.filter(
    (column) =>
      column.quickFilter !== false &&
      (column.id === alwaysShown || !isHiddenByUser(column, visibility)),
  );
}

/** The same columns, the same objects, in the same order. */
export function sameColumns<T>(
  a: readonly WjGridColumnBase<T>[],
  b: readonly WjGridColumnBase<T>[],
): boolean {
  return a.length === b.length && a.every((column, index) => column === b[index]);
}

/** The column's show condition matches its group's state. */
function showsWhen<T>(column: WjGridColumnBase<T>, isOpen: boolean): boolean {
  const showWhen = column.showWhen ?? 'always';
  return showWhen === 'always' || (showWhen === 'open') === isOpen;
}

/**
 * The open state of each group that collapse applies to (#264, Terms): a group declared
 * collapsible, with a member column besides the always-shown one whose `showWhen` is not
 * `'always'`, and in which both states leave a member column shown. A member column counts
 * unless the user hid it; `hideBelow` is left out, so the grid's width never changes the result
 * (D5). Groups are by id among `groupIds`; `isOpen` gives a group's state.
 */
export function collapseStates<T>(
  columns: readonly WjGridColumnBase<T>[],
  alwaysShown: string | undefined,
  visibility: Readonly<Record<string, boolean>>,
  groupIds: ReadonlySet<string>,
  isOpen: (groupId: string) => boolean,
): ReadonlyMap<string, boolean> {
  const states = new Map<string, boolean>();
  for (const [groupId, members] of membersByGroup(columns, groupIds)) {
    if (collapseApplies(members, alwaysShown, visibility)) {
      states.set(groupId, isOpen(groupId));
    }
  }
  return states;
}

/** A group is declared collapsible, and neither of its states would leave it empty. */
function collapseApplies<T>(
  members: readonly WjGridColumnBase<T>[],
  alwaysShown: string | undefined,
  visibility: Readonly<Record<string, boolean>>,
): boolean {
  const others = members.filter((column) => column.id !== alwaysShown);
  const isDeclaredCollapsible = others.some((column) => (column.showWhen ?? 'always') !== 'always');
  const keepsAColumn = (isOpen: boolean) =>
    others.length < members.length ||
    others.some((column) => !isHiddenByUser(column, visibility) && showsWhen(column, isOpen));
  return isDeclaredCollapsible && keepsAColumn(true) && keepsAColumn(false);
}

/** The member columns of each group of `groupIds`: the columns that name it in `columnGroup`. */
function membersByGroup<T>(
  columns: readonly WjGridColumnBase<T>[],
  groupIds: ReadonlySet<string>,
): ReadonlyMap<string, readonly WjGridColumnBase<T>[]> {
  const members = new Map<string, WjGridColumnBase<T>[]>();
  for (const column of columns) {
    const groupId = column.columnGroup;
    if (groupId !== undefined && groupIds.has(groupId)) {
      members.set(groupId, [...(members.get(groupId) ?? []), column]);
    }
  }
  return members;
}

/** Two sets of open states by value, so a toggle that changes nothing stops there. */
export function sameStates(
  a: ReadonlyMap<string, boolean>,
  b: ReadonlyMap<string, boolean>,
): boolean {
  return a.size === b.size && [...a].every(([id, isOpen]) => b.get(id) === isOpen);
}

/**
 * Two sets of reasons by value, so a resize that crosses no `hideBelow` stops at the computed
 * that holds them and nothing downstream runs again.
 */
export function sameReasons(
  a: ReadonlyMap<string, HiddenReason>,
  b: ReadonlyMap<string, HiddenReason>,
): boolean {
  if (a.size !== b.size) {
    return false;
  }
  for (const [id, reason] of a) {
    if (b.get(id) !== reason) {
      return false;
    }
  }
  return true;
}

/**
 * The declared columns of `order` that are not `hidden`, in that order; ids of `order` that no
 * column declares are left out.
 */
export function shownColumns<Column extends WjGridColumnBase<never>>(
  columns: readonly Column[],
  order: readonly string[],
  hidden: ReadonlyMap<string, HiddenReason>,
): readonly Column[] {
  const byId = new Map(columns.map((column) => [column.id, column]));
  return order.flatMap((id) => {
    const column = byId.get(id);
    return column && !hidden.has(id) ? [column] : [];
  });
}
