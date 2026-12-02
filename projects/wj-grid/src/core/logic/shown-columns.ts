import { WjGridColumn } from '../model/wj-grid-column';

/** Why a declared column is not shown: the grid is too narrow for it, or the user hid it. */
export type HiddenReason = 'space' | 'user';

/**
 * The hidden columns and why, at a grid `widthRem` wide. The always-shown column is never
 * hidden; a `hideBelow` wider than the grid wins over the user's choice; the user hides only a
 * `hideable` column, through `visibility`, else its declared `visible`.
 */
export function hiddenReasons<T>(
  columns: readonly WjGridColumn<T>[],
  alwaysShown: string | undefined,
  visibility: Readonly<Record<string, boolean>>,
  widthRem: number,
): ReadonlyMap<string, HiddenReason> {
  const reasons = new Map<string, HiddenReason>();
  for (const column of columns) {
    const reason = column.id === alwaysShown ? null : reasonOf(column, visibility, widthRem);
    if (reason) {
      reasons.set(column.id, reason);
    }
  }
  return reasons;
}

function reasonOf<T>(
  column: WjGridColumn<T>,
  visibility: Readonly<Record<string, boolean>>,
  widthRem: number,
): HiddenReason | null {
  if (widthRem < (column.hideBelow ?? 0)) {
    return 'space';
  }
  const isHiddenByUser =
    column.hideable === true && (visibility[column.id] ?? column.visible ?? true) === false;
  return isHiddenByUser ? 'user' : null;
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
export function shownColumns<T>(
  columns: readonly WjGridColumn<T>[],
  order: readonly string[],
  hidden: ReadonlyMap<string, HiddenReason>,
): readonly WjGridColumn<T>[] {
  const byId = new Map(columns.map((column) => [column.id, column]));
  return order.flatMap((id) => {
    const column = byId.get(id);
    return column && !hidden.has(id) ? [column] : [];
  });
}
