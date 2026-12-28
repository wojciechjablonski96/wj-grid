import type { MenuFragment } from '../../core/contracts/menu-contributor';
import type { GroupCell, HeaderPlan } from '../../core/logic/column-groups';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';

/** A group cell's fragment, as the menu contributors read it (#449, § 2). */
export function menuFragment<T>(
  cell: GroupCell,
  resolved: readonly WjGridResolvedColumn<T>[],
): MenuFragment<T> {
  const columns = resolved.slice(cell.firstColumn, cell.firstColumn + cell.span);
  return {
    target: {
      kind: 'group',
      key: cell.key,
      groupId: cell.groupId,
      originColumnId: columns[0]?.id ?? '',
    },
    header: cell.header,
    columns,
  };
}

/** The fragment with this key in the header plan, or null when it is no longer there. */
export function menuFragmentOf<T>(
  key: string,
  plan: HeaderPlan,
  resolved: readonly WjGridResolvedColumn<T>[],
): MenuFragment<T> | null {
  for (const row of plan.groupRows) {
    for (const item of row) {
      if (item.kind === 'group' && item.key === key) {
        return menuFragment(item, resolved);
      }
    }
  }
  return null;
}
