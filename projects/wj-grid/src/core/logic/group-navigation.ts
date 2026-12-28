/**
 * The keyboard model of group cells (#264, § 6 of the design): pure functions over the header
 * plan and the shown column ids. A group cell is addressed by its group and origin column, never
 * by a row number; the leaf header row stays logical row 0.
 */

import type { WjGridLayout } from '../model/wj-grid-layout';
import type { GroupCell, GroupRowItem, HeaderPlan } from './column-groups';
import {
  ActiveCell,
  CellFocus,
  GridDims,
  GridPosition,
  GroupFocus,
  KeyMods,
  RESERVED,
} from './grid-navigation';

/** Where a key moves focus among the header cells: a group cell, by group and origin column. */
export interface GroupPosition {
  readonly groupId: string;
  readonly originColumnId: string;
}

/** A group cell's place in the plan: its row (0 is header row 1) and the cell. */
export interface PlacedFragment {
  readonly row: number;
  readonly cell: GroupCell;
}

/**
 * Where a key moves focus when it involves a group cell: from a group cell, every key; from a
 * leaf header, Up; from any cell, Ctrl+Home. Returns a group position, a cell position,
 * {@link RESERVED} for a key that is taken but moves nothing, or `null` for a key left to
 * `nextCell` (a cell without groups involved) or to the content, the browser and the OS.
 */
export function nextGroupCell(
  active: CellFocus | GroupFocus,
  key: string,
  mods: KeyMods,
  plan: HeaderPlan,
  shownIds: readonly string[],
  dims: GridDims,
): GroupPosition | GridPosition | typeof RESERVED | null {
  if (mods.alt || plan.groupRows.length === 0) {
    return null;
  }
  const ctrl = mods.ctrl || mods.meta;
  if (ctrl && key === 'Home' && !mods.shift) {
    return topStartCell(plan, shownIds);
  }
  if (active.kind === 'cell') {
    const isPlainUp = key === 'ArrowUp' && !ctrl && !mods.shift;
    return isPlainUp && active.row === 0 ? innermostGroupOf(plan, shownIds, active.column) : null;
  }
  const placed = activeFragment(active, plan, shownIds);
  if (!placed) {
    return null;
  }
  if (ctrl) {
    return ctrlKeyOnGroup(key, dims);
  }
  return keyOnGroup(key, mods, { active, placed, plan, shownIds }, dims);
}

/**
 * The fragment of the active group that spans its origin column, and its row; null when none
 * does (recovery has not run yet).
 */
export function activeFragment(
  active: GroupFocus,
  plan: HeaderPlan,
  shownIds: readonly string[],
): PlacedFragment | null {
  const column = shownIds.indexOf(active.originColumnId);
  for (const [row, items] of plan.groupRows.entries()) {
    const cell = items.find((item) => isGroupOf(item, active.groupId) && spans(item, column));
    if (cell?.kind === 'group') {
      return { row, cell };
    }
  }
  return null;
}

/**
 * The group focus after the shown columns or the plan changed: the same focus while a fragment
 * of the group spans the origin column; else the group's first fragment, with its first column
 * as the origin; else `null`, and focus goes to the origin column's leaf header. Card layout
 * draws no group cell, so it always gives `null` (#328). Unchanged input returns the same object.
 */
export function recoverGroupFocus(
  active: GroupFocus,
  plan: HeaderPlan,
  shownIds: readonly string[],
  layout: WjGridLayout = 'table',
): GroupFocus | null {
  if (layout === 'cards') {
    return null;
  }
  if (activeFragment(active, plan, shownIds)) {
    return active;
  }
  const first = plan.groupRows.flat().find((item) => isGroupOf(item, active.groupId));
  return first?.kind === 'group' ? groupFocusOn(first, shownIds) : null;
}

/**
 * The group focus a pointer or the app gives to the fragment `key`: the current origin column
 * when the fragment spans it, else the fragment's first column; null for an unknown key.
 */
export function focusOnFragment(
  key: string,
  active: ActiveCell | null,
  plan: HeaderPlan,
  shownIds: readonly string[],
): GroupFocus | null {
  const cell = plan.groupRows.flat().find((item) => item.kind === 'group' && item.key === key);
  if (cell?.kind !== 'group') {
    return null;
  }
  const origin = active?.kind === 'group' ? active.originColumnId : active?.columnId;
  const keepsOrigin = origin !== undefined && spans(cell, shownIds.indexOf(origin));
  return keepsOrigin
    ? { kind: 'group', groupId: cell.groupId, originColumnId: origin, mode: 'navigation' }
    : groupFocusOn(cell, shownIds);
}

/** The fragment key of a group focus, to find its element in the current render (D9). */
export function fragmentKeyOf(
  active: GroupFocus,
  plan: HeaderPlan,
  shownIds: readonly string[],
): string | null {
  return activeFragment(active, plan, shownIds)?.cell.key ?? null;
}

/** The active group cell, where it is drawn, and the plan it is drawn in. */
interface OnGroup {
  readonly active: GroupFocus;
  readonly placed: PlacedFragment;
  readonly plan: HeaderPlan;
  readonly shownIds: readonly string[];
}

/** A key on a group cell without Ctrl. */
function keyOnGroup(
  key: string,
  mods: KeyMods,
  on: OnGroup,
  dims: GridDims,
): GroupPosition | GridPosition | typeof RESERVED | null {
  if (key === ' ' || mods.shift) {
    return key === ' ' || key.startsWith('Arrow') ? RESERVED : null;
  }
  const row = on.placed.row;
  const items = on.plan.groupRows[row];
  switch (key) {
    case 'ArrowUp':
      return row === 0 ? RESERVED : groupAbove(on);
    case 'ArrowDown':
      return groupBelow(on) ?? { row: 0, column: on.shownIds.indexOf(on.active.originColumnId) };
    case 'ArrowLeft':
      return sideways(items, on.placed.cell, dims.rtl ? 1 : -1, on.shownIds);
    case 'ArrowRight':
      return sideways(items, on.placed.cell, dims.rtl ? -1 : 1, on.shownIds);
    case 'Home':
      return edgeOf(items, 'first', on.shownIds);
    case 'End':
      return edgeOf(items, 'last', on.shownIds);
    case 'PageUp':
    case 'PageDown':
      return RESERVED;
    default:
      return null;
  }
}

/** Ctrl+End goes to the last cell of the last row, as from any cell; other keys are left. */
function ctrlKeyOnGroup(key: string, dims: GridDims): GridPosition | null {
  return key === 'End' ? { row: dims.rowCount, column: dims.columnCount - 1 } : null;
}

/** Up: the parent group, keeping the origin column. */
function groupAbove(on: OnGroup): GroupPosition | null {
  return groupOverOrigin(on, on.placed.row - 1);
}

/** Down: the child group over the origin column; null for a spacer or the leaf row. */
function groupBelow(on: OnGroup): GroupPosition | null {
  return groupOverOrigin(on, on.placed.row + 1);
}

/** The group cell of `row` over the origin column, keeping the origin; null for none. */
function groupOverOrigin(on: OnGroup, row: number): GroupPosition | null {
  const column = on.shownIds.indexOf(on.active.originColumnId);
  const cell = on.plan.groupRows[row]?.find((item) => spans(item, column));
  return cell?.kind === 'group'
    ? { groupId: cell.groupId, originColumnId: on.active.originColumnId }
    : null;
}

/** The previous (`step` -1) or next (`step` 1) group cell of the row, skipping spacers. */
function sideways(
  items: readonly GroupRowItem[],
  from: GroupCell,
  step: -1 | 1,
  shownIds: readonly string[],
): GroupPosition | typeof RESERVED {
  const cells = items.filter((item): item is GroupCell => item.kind === 'group');
  const target = cells[cells.indexOf(from) + step];
  return target ? positionOn(target, shownIds) : RESERVED;
}

function edgeOf(
  items: readonly GroupRowItem[],
  edge: 'first' | 'last',
  shownIds: readonly string[],
): GroupPosition {
  const cells = items.filter((item): item is GroupCell => item.kind === 'group');
  return positionOn(edge === 'first' ? cells[0] : cells.at(-1)!, shownIds);
}

/** Up from a leaf header: the nearest group cell above the column; nothing without one. */
function innermostGroupOf(
  plan: HeaderPlan,
  shownIds: readonly string[],
  column: number,
): GroupPosition | null {
  for (const items of [...plan.groupRows].reverse()) {
    const cell = items.find((item) => spans(item, column));
    if (cell?.kind === 'group') {
      return { groupId: cell.groupId, originColumnId: shownIds[column] };
    }
  }
  return null;
}

/** Ctrl+Home: the group cell of header row 1 over the first column, else its leaf header. */
function topStartCell(plan: HeaderPlan, shownIds: readonly string[]): GroupPosition | GridPosition {
  const first = plan.groupRows[0][0];
  return first?.kind === 'group' ? positionOn(first, shownIds) : { row: 0, column: 0 };
}

function positionOn(cell: GroupCell, shownIds: readonly string[]): GroupPosition {
  return { groupId: cell.groupId, originColumnId: shownIds[cell.firstColumn] };
}

function groupFocusOn(cell: GroupCell, shownIds: readonly string[]): GroupFocus {
  return { kind: 'group', ...positionOn(cell, shownIds), mode: 'navigation' };
}

function isGroupOf(item: GroupRowItem, groupId: string): boolean {
  return item.kind === 'group' && item.groupId === groupId;
}

function spans(item: GroupRowItem, column: number): boolean {
  return column >= item.firstColumn && column < item.firstColumn + item.span;
}
