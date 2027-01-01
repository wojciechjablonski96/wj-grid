import type { RowPlace } from './row-places';

/** A place by the index of the displayed row it is next to, or in. */
export interface DrawnPlace {
  readonly kind: RowPlace['kind'];
  readonly row: number;
}

/** A dragged row among the rows of the page. Heights and offsets are in rem. */
export interface DraggedRow {
  /** The index of the held row. */
  readonly held: number;
  /** Where it would go; `null` where there is no place but its own. */
  readonly place: DrawnPlace | null;
  offsetOf(index: number): number;
  /** The height of a row with its open detail. */
  extentOf(index: number): number;
  /** Whether a row moves with the held one. */
  goesAlong(index: number): boolean;
}

/** The room the other rows make for a dragged one (#947, D5). */
export interface RowRoom {
  /** The rows that move, from `first` to the one before `end`. */
  readonly first: number;
  readonly end: number;
  /** How far down they are drawn, in rem; up when negative. */
  readonly shift: number;
  /** Where the held row would be; `null` when it goes inside another. */
  readonly slot: { readonly top: number; readonly height: number } | null;
}

/**
 * The rows between the held one and its place are drawn one held row further: the order and the
 * offsets stay as they are. Nothing moves while only rows that go along are in between.
 */
export function roomFor(rows: DraggedRow): RowRoom {
  const { held, place } = rows;
  const height = rows.extentOf(held);
  const isInside = place?.kind === 'inside';
  const stay: RowRoom = {
    first: held,
    end: held,
    shift: 0,
    slot: isInside ? null : { top: rows.offsetOf(held), height },
  };
  if (place === null) {
    return stay;
  }
  const isAbove = place.row < held;
  // Going into a row, it passes those before that one, on its own side.
  const isPastRow = isInside ? isAbove : place.kind === 'after';
  const at = place.row + (isPastRow ? 1 : 0);
  const [first, end] = isAbove ? [at, held] : [held + 1, at];
  if (!isAnyLeft(rows, first, end)) {
    return stay;
  }
  const last = end - 1;
  const top = isAbove ? rows.offsetOf(first) : rows.offsetOf(last) + rows.extentOf(last) - height;
  return { first, end, shift: isAbove ? height : -height, slot: isInside ? null : { top, height } };
}

/** Whether a row from `first` to the one before `end` stays when the held one goes. */
function isAnyLeft(rows: DraggedRow, first: number, end: number): boolean {
  for (let index = first; index < end; index++) {
    if (!rows.goesAlong(index)) {
      return true;
    }
  }
  return false;
}
