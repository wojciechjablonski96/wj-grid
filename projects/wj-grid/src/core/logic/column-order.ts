/**
 * The column order: pure functions over column
 * ids, shared by the grid, the chooser and the move gestures.
 */

import { Placement, moveBlock } from './column-moves';
import { hasAnyModifier } from './key-modifiers';
import { ModeKey, isHorizontalArrow, isIgnoredInModalMode } from './mode-keys';

/** Where a moved column lands, next to its anchor. */
export type MoveSide = 'before' | 'after';

/** Towards the first or the last position, in the order of the ids (not on screen). */
export type MoveDirection = 'start' | 'end';

/** The anchor and side that put a column at a new position, as `move` takes them. */
export interface MoveTarget {
  readonly anchorId: string;
  readonly side: MoveSide;
}

/**
 * The order the grid shows: the saved ids first, without repeats (the first wins), unknown
 * ids kept in place; then each declared id missing from them, in declaration order, after its
 * nearest declared predecessor already placed, else before its nearest declared successor already
 * placed, else at the end. A column removed and declared again finds its old entry, which wins.
 * With `saved` empty it returns `declaredIds`. It never mutates its inputs.
 */
export function effectiveOrder(
  declaredIds: readonly string[],
  saved: readonly string[],
): readonly string[] {
  if (saved.length === 0) {
    return declaredIds;
  }
  const order = [...new Set(saved)];
  const placed = new Set(order);
  declaredIds.forEach((id, index) => {
    if (placed.has(id)) {
      return;
    }
    const before = nearestPlaced(declaredIds, index, -1, placed);
    const after = before === undefined ? nearestPlaced(declaredIds, index, 1, placed) : undefined;
    if (before !== undefined) {
      order.splice(order.indexOf(before) + 1, 0, id);
    } else if (after !== undefined) {
      order.splice(order.indexOf(after), 0, id);
    } else {
      order.push(id);
    }
    placed.add(id);
  });
  return order;
}

/** The nearest id from `index` in direction `step` (exclusive) that is in `placed`. */
function nearestPlaced(
  ids: readonly string[],
  index: number,
  step: 1 | -1,
  placed: ReadonlySet<string>,
): string | undefined {
  for (let i = index + step; i >= 0 && i < ids.length; i += step) {
    if (placed.has(ids[i])) {
      return ids[i];
    }
  }
  return undefined;
}

/**
 * `order` with `id` removed and inserted before or after `anchorId`. Returns `order` itself when
 * nothing changes (an identity check), or when either id is not in it. Because `id` is removed
 * first, the result is the same from the effective order and from an order with a pending move of
 * `id` applied.
 */
export function move(
  order: readonly string[],
  id: string,
  anchorId: string,
  side: MoveSide,
): readonly string[] {
  return moveBlock(order, [id], { anchorId, side });
}

/** The ids that appear more than once, each once, in order of their first repeat. */
export function duplicateIds(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) {
      repeated.add(id);
    }
    seen.add(id);
  }
  return [...repeated];
}

/** What the grid does after a key in move mode. */
export type MoveEffect = 'step' | 'limit' | 'confirm' | 'cancel' | 'ignore' | 'pass';

/**
 * A key's result in move mode: the next target (`null` when the column stays where it is), the
 * effect, and whether the key's default action is prevented. On `confirm` and `cancel` the mode
 * ends; the grid writes the order shown with `target` on confirm.
 */
export interface MoveKeyResult {
  readonly target: MoveTarget | null;
  readonly effect: MoveEffect;
  readonly preventDefault: boolean;
}

/**
 * The key table of move mode. Steps go through `context.placements`, the unit's legal places in
 * logical order with its own place as `null`: an arrow takes the next one, Home and End the first
 * and the last, from the one `target` names. "Towards the end" is ArrowRight in LTR and ArrowLeft
 * in RTL. Arrows act only without a modifier and repeat when held; any other held key is ignored,
 * so held Enter does not confirm twice. Stepping back to the own place gives `null`, so the order
 * shown is the effective one again.
 */
export function applyMoveKey(
  target: MoveTarget | null,
  key: ModeKey,
  context: MoveContext,
): MoveKeyResult {
  // The same order of checks as resize mode (src/README.md, Keyboard contract), but arrows, Home
  // and End are gated by any modifier, Shift included.
  const gated = hasAnyModifier(key);
  if (isHorizontalArrow(key)) {
    const step = (key.key === 'ArrowRight') !== context.rtl ? 1 : -1;
    return gated
      ? moveResult(target, 'ignore')
      : stepTo(target, context.placements, (current) => current + step);
  }
  if (key.repeat) {
    return moveResult(target, 'ignore');
  }
  switch (key.key) {
    case 'Home':
    case 'End':
      return gated
        ? moveResult(target, 'ignore')
        : stepTo(target, context.placements, () =>
            key.key === 'End' ? context.placements.length - 1 : 0,
          );
    case 'Enter':
      return key.altKey ? moveResult(target, 'pass', false) : moveResult(target, 'confirm');
    case 'Escape':
      return moveResult(null, 'cancel');
    case 'Tab':
      return moveResult(target, 'confirm', false);
  }
  return isIgnoredInModalMode(key)
    ? moveResult(target, 'ignore')
    : moveResult(target, 'pass', false);
}

/** What `applyMoveKey` reads besides the key and the pending target. */
export interface MoveContext {
  /** The unit's legal places, in logical order, its own place included. */
  readonly placements: readonly Placement[];
  readonly rtl: boolean;
}

function moveResult(
  target: MoveTarget | null,
  effect: MoveEffect,
  preventDefault = true,
): MoveKeyResult {
  return { target, effect, preventDefault };
}

/**
 * A step to the placement `pick` chooses from the index of the current one: a limit when there is
 * none there, or it is the current one.
 */
function stepTo(
  target: MoveTarget | null,
  placements: readonly Placement[],
  pick: (current: number) => number,
): MoveKeyResult {
  const named = placements.findIndex((placement) => sameTarget(placement.target, target));
  const current = named >= 0 ? named : placements.findIndex((placement) => !placement.target);
  const next = pick(current);
  if (current < 0 || next === current || next < 0 || next >= placements.length) {
    return moveResult(target, 'limit');
  }
  return moveResult(placements[next].target, 'step');
}

/** Whether two targets name the same anchor and side; `null` equals only `null`. */
export function sameTarget(a: MoveTarget | null, b: MoveTarget | null): boolean {
  if (a === null || b === null) {
    return a === b;
  }
  return a.anchorId === b.anchorId && a.side === b.side;
}

/** A shown header's physical edges in the grid's content coordinates, `left < right`. */
export interface HeaderBounds {
  readonly id: string;
  readonly left: number;
  readonly right: number;
}

/** The auto-scroll speed of a mouse drag near an edge, in px per ms. */
export const EDGE_SCROLL_SPEED = 0.5;

/** The band along each edge where a drag of a column scrolls, in rem. */
export const EDGE_SCROLL_ZONE = 3;

/**
 * The pixels to add to `scrollLeft` for a pointer at viewport x `x` over a scroll container
 * whose visible box spans `left` to `right`: 0 farther than `zone` from both edges, else
 * `EDGE_SCROLL_SPEED` times `elapsedMs`, negative near the left edge. `scrollLeft` grows towards
 * the right in both directions, so right-to-left needs nothing more.
 */
export function edgeScrollStep(
  x: number,
  left: number,
  right: number,
  zone: number,
  elapsedMs: number,
): number {
  const step = EDGE_SCROLL_SPEED * elapsedMs;
  if (x < left + zone) {
    return -step;
  }
  return x > right - zone ? step : 0;
}

/** Whether two orders show the shown ids in the same order. */
export function sameShown(
  a: readonly string[],
  b: readonly string[],
  shownIds: ReadonlySet<string>,
): boolean {
  const left = a.filter((id) => shownIds.has(id));
  const right = b.filter((id) => shownIds.has(id));
  return left.every((id, index) => id === right[index]);
}
