import type { MenuItem } from '../../core/contracts/menu-contributor';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';

/** The id of the move item. */
export type MoveItemId = 'move';

/**
 * Move column, with `reorderColumns` only (#262 D8, D10); disabled while one column is shown,
 * as there is nowhere to move it.
 */
export function moveMenuItems(
  reorder: boolean,
  shownCount: number,
  texts: WjGridTexts,
): MenuItem[] {
  return reorder
    ? [
        {
          id: 'move',
          label: texts.menuMove,
          kind: 'command',
          group: 'column',
          disabled: shownCount < 2,
        },
      ]
    : [];
}
