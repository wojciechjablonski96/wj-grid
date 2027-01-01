import type { WjGridColumnBase } from '../model/wj-grid-column-base';

/**
 * The user can hide this column: it is `hideable` and not the always-shown column,
 * which is the row header, else the first declared column with data (#990).
 */
export function canHide<T>(column: WjGridColumnBase<T>, alwaysShown: string | undefined): boolean {
  return !!column.hideable && column.id !== alwaysShown;
}
