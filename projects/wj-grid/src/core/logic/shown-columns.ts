import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { isControlColumn } from './control-columns';
import { ownValue } from './own-value';

/**
 * Why a declared column is not shown: the grid is too narrow for it, the user hid it, or a group
 * around it is in the state that hides it (#264, D5).
 */
export type HiddenReason = 'space' | 'user' | 'collapsed';

/**
 * The hidden columns and why, at a grid `widthRem` wide. The always-shown column is never
 * hidden. The reasons are checked in a fixed order (D5): a `hideBelow` wider than the grid, then
 * the user's choice (a `hideable` column, through `visibility`, else its declared `visible`),
 * then the state of the groups around it, which hides the columns in `collapsed`
 * (`hidingGroups`).
 */
export function hiddenReasons<T>(
  columns: readonly WjGridColumnBase<T>[],
  alwaysShown: string | undefined,
  visibility: Readonly<Record<string, boolean>>,
  widthRem: number,
  collapsed: Pick<ReadonlySet<string>, 'has'> = new Set(),
): ReadonlyMap<string, HiddenReason> {
  const reasons = new Map<string, HiddenReason>();
  for (const column of columns) {
    const reason =
      column.id === alwaysShown ? null : reasonOf(column, visibility, widthRem, collapsed);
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
  collapsed: Pick<ReadonlySet<string>, 'has'>,
): HiddenReason | null {
  if (widthRem < (column.hideBelow ?? 0)) {
    return 'space';
  }
  if (isHiddenByUser(column, visibility)) {
    return 'user';
  }
  return collapsed.has(column.id) ? 'collapsed' : null;
}

/** The user hid the column: only a `hideable` one, through `visibility`, else its `visible`. */
export function isHiddenByUser<T>(
  column: WjGridColumnBase<T>,
  visibility: Readonly<Record<string, boolean>>,
): boolean {
  return (
    column.hideable === true &&
    (ownValue(visibility, column.id) ?? column.visible ?? true) === false
  );
}

/** The column that never hides: the row header, else the first declared one that has data. */
export function alwaysShownId(columns: readonly WjGridColumnBase<never>[]): string | undefined {
  const named = columns.find((column) => column.rowHeader);
  return (named ?? columns.find((column) => !isControlColumn(column)) ?? columns[0])?.id;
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
