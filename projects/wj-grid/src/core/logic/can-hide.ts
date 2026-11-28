import { WjGridColumn } from '../model/wj-grid-column';

/**
 * The user can hide this column: it is `hideable` and not the always-shown column (#262, D4),
 * which is the row header, else the first declared column.
 */
export function canHide<T>(column: WjGridColumn<T>, alwaysShown: string | undefined): boolean {
  return !!column.hideable && column.id !== alwaysShown;
}
