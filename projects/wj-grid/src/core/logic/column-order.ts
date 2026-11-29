/**
 * The column order: pure functions over column
 * ids, shared by the grid, the chooser and the move gestures.
 */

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
  if (id === anchorId || !order.includes(id) || !order.includes(anchorId)) {
    return order;
  }
  const result = order.filter((other) => other !== id);
  const anchor = result.indexOf(anchorId);
  result.splice(side === 'before' ? anchor : anchor + 1, 0, id);
  return result.every((other, index) => other === order[index]) ? order : result;
}

/**
 * The target one shown position towards the start or the end: before the previous shown column,
 * or after the next one. Hidden and unknown ids are skipped and keep their places. `null` at an
 * edge, or when `id` is not shown.
 */
export function shownStep(
  order: readonly string[],
  shownIds: ReadonlySet<string>,
  id: string,
  direction: MoveDirection,
): MoveTarget | null {
  const shown = order.filter((other) => shownIds.has(other));
  const index = shown.indexOf(id);
  if (index < 0) {
    return null;
  }
  const neighbour = shown[direction === 'end' ? index + 1 : index - 1];
  return neighbour === undefined
    ? null
    : { anchorId: neighbour, side: direction === 'end' ? 'after' : 'before' };
}

/** The target at the first or last shown position; `null` when `id` is already there or hidden. */
export function shownEdge(
  order: readonly string[],
  shownIds: ReadonlySet<string>,
  id: string,
  edge: MoveDirection,
): MoveTarget | null {
  const shown = order.filter((other) => shownIds.has(other));
  if (!shown.includes(id)) {
    return null;
  }
  const anchor = edge === 'end' ? shown[shown.length - 1] : shown[0];
  return anchor === id ? null : { anchorId: anchor, side: edge === 'end' ? 'after' : 'before' };
}

/**
 * The target one position towards the start or the end among the declared columns, shown or
 * hidden, for the column chooser's list; `null` at an edge.
 */
export function listStep(
  order: readonly string[],
  declaredIds: readonly string[],
  id: string,
  direction: MoveDirection,
): MoveTarget | null {
  return shownStep(order, new Set(declaredIds), id, direction);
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
 * The key table of move mode. `order` is the effective order, without the pending target;
 * steps are taken on the order shown with it applied. "Towards the end" is ArrowRight in LTR and
 * ArrowLeft in RTL. Arrows act only without a modifier and repeat when held; any other held key
 * is ignored, so held Enter does not confirm twice. A target that shows the columns in their
 * effective order becomes `null`, so stepping back over a hidden column changes nothing.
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
    const towardsEnd = (key.key === 'ArrowRight') !== context.rtl;
    return gated
      ? moveResult(target, 'ignore')
      : moveTo(target, context, (shown) =>
          shownStep(shown, context.shownIds, context.columnId, towardsEnd ? 'end' : 'start'),
        );
  }
  if (key.repeat) {
    return moveResult(target, 'ignore');
  }
  switch (key.key) {
    case 'Home':
    case 'End':
      return gated
        ? moveResult(target, 'ignore')
        : moveTo(target, context, (shown) =>
            shownEdge(
              shown,
              context.shownIds,
              context.columnId,
              key.key === 'End' ? 'end' : 'start',
            ),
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
interface MoveContext {
  readonly order: readonly string[];
  readonly shownIds: ReadonlySet<string>;
  readonly columnId: string;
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
 * A step to the target `nextTarget` picks on the order shown with the pending target applied: a
 * limit when it picks none, else the new target, or `null` when it shows the effective order.
 */
function moveTo(
  target: MoveTarget | null,
  context: MoveContext,
  nextTarget: (shown: readonly string[]) => MoveTarget | null,
): MoveKeyResult {
  const { order, shownIds, columnId } = context;
  const shown = target ? move(order, columnId, target.anchorId, target.side) : order;
  const next = nextTarget(shown);
  if (next === null) {
    return moveResult(target, 'limit');
  }
  const moved = move(order, columnId, next.anchorId, next.side);
  return moveResult(sameShown(moved, order, shownIds) ? null : next, 'step');
}

/** A shown header's physical edges in the grid's content coordinates, `left < right`. */
export interface HeaderBounds {
  readonly id: string;
  readonly left: number;
  readonly right: number;
}

/**
 * The drop target of a mouse drag: the header under the content x `x`, or the nearest
 * one when `x` is in a gap or beyond either end, and the half hit. The half towards the inline
 * start places before it, the other after (mirrored when `rtl`). `null` when the move would
 * leave the order of `bounds` unchanged, or `movingId` is not in it.
 */
export function dropTarget(
  bounds: readonly HeaderBounds[],
  x: number,
  rtl: boolean,
  movingId: string,
): MoveTarget | null {
  let hit: HeaderBounds | undefined;
  let nearest = Infinity;
  for (const header of bounds) {
    const distance = Math.max(header.left - x, x - header.right, 0);
    if (distance < nearest) {
      hit = header;
      nearest = distance;
    }
  }
  if (hit === undefined) {
    return null;
  }
  const leftHalf = x < (hit.left + hit.right) / 2;
  const side: MoveSide = leftHalf !== rtl ? 'before' : 'after';
  const order = bounds.map((header) => header.id);
  return move(order, movingId, hit.id, side) === order ? null : { anchorId: hit.id, side };
}

/** The auto-scroll speed of a mouse drag near an edge, in px per ms. */
export const EDGE_SCROLL_SPEED = 0.5;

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
