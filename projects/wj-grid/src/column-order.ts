/**
 * The column order (docs/designs/wj-grid-262-column-reorder.md, § 3): pure functions over column
 * ids, shared by the grid, the chooser and the move gestures.
 */

/** Where a moved column lands, next to its anchor. */
export type MoveSide = 'before' | 'after';

/** Towards the first or the last position, in the order of the ids (not on screen). */
export type MoveDirection = 'start' | 'end';

/** The anchor and side that put a column at a new position, as `move` takes them. */
export interface MoveTarget {
  anchorId: string;
  side: MoveSide;
}

/**
 * The order the grid shows (D1, D3): the saved ids first, without repeats (the first wins), unknown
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
  return result.every((other, i) => other === order[i]) ? order : result;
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
