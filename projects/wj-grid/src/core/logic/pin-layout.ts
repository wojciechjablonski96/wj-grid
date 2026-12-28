/**
 * Column pinning: pure functions over column
 * ids and widths, shared by the grid, the chooser and the move gestures.
 */

import type { WjGridPin } from '../model/wj-grid-column-base';

/** The share of the grid's width the stuck columns may take before a side pauses. */
export const PIN_SHARE = 0.5;

/** A side columns stick to. */
export type PinSide = Exclude<WjGridPin, 'none'>;

/** A shown column as the pinned layout needs it: its id and its pinned width in rem. */
export interface PinnedColumn {
  readonly id: string;
  readonly width: number;
}

/** Where each shown column sticks, at the grid's current width. */
export interface PinLayout {
  /** The stuck columns and their side; a column of a paused side, or unpinned, is absent. */
  readonly side: ReadonlyMap<string, PinSide>;
  /** Each stuck column's sticky inset, in rem, from its own side's edge. */
  readonly offset: ReadonlyMap<string, number>;
  /** The inner edge of each stuck side: its last start column and its first end column. */
  readonly edges: ReadonlySet<string>;
  /** The stuck width of the start side, in rem. */
  readonly start: number;
  /** The stuck width of the end side, in rem. */
  readonly end: number;
}

/** The layout of a grid with nothing stuck. */
export const NO_PIN_LAYOUT: PinLayout = {
  side: new Map(),
  offset: new Map(),
  edges: new Set(),
  start: 0,
  end: 0,
};

/**
 * The side each declared column is pinned to: its `pinning` entry when the grid lets the
 * user pin and the entry is a side, else its declared `pinned`, else `none`.
 */
export function chosenSides(
  columns: readonly { readonly id: string; readonly pinned?: PinSide | undefined }[],
  pinning: Readonly<Record<string, unknown>>,
  enabled: boolean,
): ReadonlyMap<string, WjGridPin> {
  return new Map(
    columns.map((column) => {
      const entry = enabled && Object.hasOwn(pinning, column.id) ? pinning[column.id] : undefined;
      return [column.id, isPin(entry) ? entry : (column.pinned ?? 'none')];
    }),
  );
}

/**
 * The display order: the ids of `order` with the start ones first, then the unpinned and
 * unknown ones, then the end ones, each side in its order. Returns `order` itself when nothing
 * moves, so the computeds downstream stop there.
 */
export function pinSideOrder(
  order: readonly string[],
  sides: ReadonlyMap<string, WjGridPin>,
): readonly string[] {
  const start = order.filter((id) => sides.get(id) === 'start');
  const end = order.filter((id) => sides.get(id) === 'end');
  if (start.length === 0 && end.length === 0) {
    return order;
  }
  const bySide = [...start, ...order.filter((id) => !isSide(sides.get(id))), ...end];
  return bySide.every((id, index) => id === order[index]) ? order : bySide;
}

/**
 * The stuck side, offset and edge of each shown column, in display order, at a grid `widthRem`
 * wide: when both sides take more than `PIN_SHARE` of the grid, the end side pauses; when
 * the start side alone still does, it pauses too. A paused side's columns are absent from the
 * result, so they lay out as unpinned columns. `Infinity` (the grid not yet measured) pauses
 * nothing.
 */
export function pinLayout(
  columns: readonly PinnedColumn[],
  sides: ReadonlyMap<string, WjGridPin>,
  widthRem: number,
): PinLayout {
  const startColumns = columns.filter((column) => sides.get(column.id) === 'start');
  const endColumns = columns.filter((column) => sides.get(column.id) === 'end');
  const [startSticks, endSticks] = sticking(total(startColumns), total(endColumns), widthRem);
  const stuckStart = startSticks ? startColumns : [];
  const stuckEnd = endSticks ? endColumns : [];
  if (stuckStart.length === 0 && stuckEnd.length === 0) {
    return NO_PIN_LAYOUT;
  }
  const side = new Map<string, PinSide>();
  const offset = new Map<string, number>();
  let inset = 0;
  for (const column of stuckStart) {
    side.set(column.id, 'start');
    offset.set(column.id, inset);
    inset += column.width;
  }
  const start = inset;
  inset = 0;
  for (const column of [...stuckEnd].reverse()) {
    side.set(column.id, 'end');
    offset.set(column.id, inset);
    inset += column.width;
  }
  const edges = new Set<string>();
  if (stuckStart.length > 0) {
    edges.add(stuckStart.at(-1)!.id);
  }
  if (stuckEnd.length > 0) {
    edges.add(stuckEnd[0].id);
  }
  return { side, offset, edges, start, end: inset };
}

/** Where a header cell that spans several columns sticks: a group cell or a spacer (#264). */
export interface FragmentPin {
  /** The side it sticks to; null when it scrolls. */
  readonly pin: PinSide | null;
  /** Whether it reaches the inner edge of its stuck side. */
  readonly pinEdge: boolean;
  /** The sticky inset from the start or the end edge, in rem; null on the other side. */
  readonly insetStart: number | null;
  readonly insetEnd: number | null;
}

const NOT_STUCK: FragmentPin = { pin: null, pinEdge: false, insetStart: null, insetEnd: null };

/**
 * Where a cell over the columns `first` to `last` sticks. Its columns share a chosen side (D7),
 * so the first one tells the side: on the start side it sticks at its first column's inset, on
 * the end side at its last column's, and it reaches the inner edge when the column there does.
 */
export function fragmentPin(first: string, last: string, layout: PinLayout): FragmentPin {
  const pin = layout.side.get(first);
  if (pin === 'start') {
    return {
      pin,
      pinEdge: layout.edges.has(last),
      insetStart: layout.offset.get(first) ?? 0,
      insetEnd: null,
    };
  }
  if (pin === 'end') {
    return {
      pin,
      pinEdge: layout.edges.has(first),
      insetStart: null,
      insetEnd: layout.offset.get(last) ?? 0,
    };
  }
  return NOT_STUCK;
}

/** Two pinned layouts by value, so a resize that moves nothing stuck stops there. */
export function samePinLayout(a: PinLayout, b: PinLayout): boolean {
  return (
    a.start === b.start &&
    a.end === b.end &&
    sameMap(a.side, b.side) &&
    sameMap(a.offset, b.offset) &&
    a.edges.size === b.edges.size &&
    [...a.edges].every((id) => b.edges.has(id))
  );
}

/**
 * Whether pinning the columns `ids` to `side`, in one write, would leave that side paused at
 * `widthRem`: one id for a column, every shown column of a group for a group (#449).
 */
export function wouldPause(
  columns: readonly PinnedColumn[],
  sides: ReadonlyMap<string, WjGridPin>,
  widthRem: number,
  ids: readonly string[],
  side: PinSide,
): boolean {
  const next = new Map(sides);
  for (const id of ids) {
    next.set(id, side);
  }
  const width = (pin: PinSide): number =>
    total(columns.filter((column) => next.get(column.id) === pin));
  const [startSticks, endSticks] = sticking(width('start'), width('end'), widthRem);
  return side === 'start' ? !startSticks : !endSticks;
}

/** The ids of `ids` on the same side as `id`, for the move functions. */
export function pinSideOf(
  ids: readonly string[],
  sides: ReadonlyMap<string, WjGridPin>,
  id: string,
): ReadonlySet<string> {
  const side = sideKey(sides.get(id));
  return new Set(ids.filter((other) => sideKey(sides.get(other)) === side));
}

/** Whether the start and the end side stick, by their widths and the grid's. */
function sticking(start: number, end: number, widthRem: number): [boolean, boolean] {
  const limit = widthRem * PIN_SHARE;
  const endSticks = start + end <= limit;
  return [endSticks || start <= limit, endSticks];
}

function total(columns: readonly PinnedColumn[]): number {
  return columns.reduce((sum, column) => sum + column.width, 0);
}

function sideKey(pin: WjGridPin | undefined): WjGridPin {
  return isSide(pin) ? pin : 'none';
}

function isSide(value: unknown): value is PinSide {
  return value === 'start' || value === 'end';
}

function isPin(value: unknown): value is WjGridPin {
  return isSide(value) || value === 'none';
}

function sameMap<V>(a: ReadonlyMap<string, V>, b: ReadonlyMap<string, V>): boolean {
  if (a.size !== b.size) {
    return false;
  }
  for (const [key, value] of a) {
    if (b.get(key) !== value) {
      return false;
    }
  }
  return true;
}
