import type { MenuItem } from '../../core/contracts/menu-contributor';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';

/** The id of a move item: the column, or one of its groups (#447). */
export type MoveItemId = 'move' | `move-group:${string}`;

/** A group of the column's chain, as its Move group item needs it (#447). */
export interface MenuGroupMove {
  readonly groupId: string;
  readonly header: string;
  /** Whether the group has a legal place other than its own. */
  readonly movable: boolean;
}

/** The prefix of a Move group item's id, before the group id. */
const MOVE_GROUP = 'move-group:';

/**
 * Move column, then Move group for each group of the column's chain, innermost first (#447, D7);
 * with `reorderColumns` only. Move column is disabled while one column is shown, as there is
 * nowhere to move it; Move group while its group has no other legal place.
 */
export function moveMenuItems(
  reorder: boolean,
  shownCount: number,
  groups: readonly MenuGroupMove[],
  texts: WjGridTexts,
): MenuItem[] {
  if (!reorder) {
    return [];
  }
  return [
    {
      id: 'move',
      label: texts.menuMove,
      kind: 'command',
      group: 'column',
      icon: 'move',
      disabled: shownCount < 2,
    },
    ...groups.map((group) => groupMoveMenuItem(group, texts)),
  ];
}

/** Move group for one group: a column menu's chain, or a group cell's own group (#449, D3). */
export function groupMoveMenuItem(group: MenuGroupMove, texts: WjGridTexts): MenuItem {
  return {
    id: `${MOVE_GROUP}${group.groupId}`,
    label: texts.menuMoveGroup(group.header),
    kind: 'command',
    group: 'column',
    icon: 'move',
    disabled: !group.movable,
  };
}

/** The group a Move group item moves, or null for any other item. */
export function movedGroupOf(id: string): string | null {
  return id.startsWith(MOVE_GROUP) ? id.slice(MOVE_GROUP.length) : null;
}
