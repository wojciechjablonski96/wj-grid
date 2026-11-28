/**
 * Column pinning (docs/designs/wj-grid-263-column-pinning.md, § 3): pure functions over column
 * ids and widths, shared by the grid, the chooser and the move gestures.
 */

import type { WjGridPin } from '../model/wj-grid-column';

/** The share of the grid's width the stuck columns may take before a side pauses (D5). */
export const PIN_SHARE = 0.5;

/** A side columns stick to. */
export type PinSide = Exclude<WjGridPin, 'none'>;

/** A shown column as the pinned layout needs it: its id and its pinned width in rem. */
export interface PinnedColumn {
  readonly id: string;
  readonly width: number;
}

/** Where each shown column sticks, at the grid's current width (§ 4, § 5). */
export interface PinLayout {
  /** The stuck columns and their side; a column of a paused side, or unpinned, is absent. */
  readonly side: ReadonlyMap<string, PinSide>;
  /** Each stuck column's sticky inset, in rem, from its own side's edge. */
  readonly offset: ReadonlyMap<string, number>;
  /** The inner edge of each stuck group: its last start column and its first end column. */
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
 * The side each declared column is pinned to (D1, D2): its `pinning` entry when the grid lets the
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
 * The display order (D3): the ids of `order` with the start ones first, then the unpinned and
 * unknown ones, then the end ones, each group in its order. Returns `order` itself when nothing
 * moves, so the computeds downstream stop there.
 */
export function pinGroups(
  order: readonly string[],
  sides: ReadonlyMap<string, WjGridPin>,
): readonly string[] {
  const start = order.filter((id) => sides.get(id) === 'start');
  const end = order.filter((id) => sides.get(id) === 'end');
  if (start.length === 0 && end.length === 0) {
    return order;
  }
  const grouped = [...start, ...order.filter((id) => !isSide(sides.get(id))), ...end];
  return grouped.every((id, i) => id === order[i]) ? order : grouped;
}

/**
 * The stuck side, offset and edge of each shown column, in display order, at a grid `widthRem`
 * wide (§ 5): when both sides take more than `PIN_SHARE` of the grid, the end side pauses; when
 * the start side alone still does, it pauses too. A paused side's columns are absent from the
 * result, so they lay out as unpinned columns. `Infinity` (the grid not yet measured) pauses
 * nothing.
 */
export function pinLayout(
  columns: readonly PinnedColumn[],
  sides: ReadonlyMap<string, WjGridPin>,
  widthRem: number,
): PinLayout {
  const startColumns = columns.filter((c) => sides.get(c.id) === 'start');
  const endColumns = columns.filter((c) => sides.get(c.id) === 'end');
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

/** Whether pinning `id` to `side` would leave that side paused at `widthRem` (D8). */
export function wouldPause(
  columns: readonly PinnedColumn[],
  sides: ReadonlyMap<string, WjGridPin>,
  widthRem: number,
  id: string,
  side: PinSide,
): boolean {
  const next = new Map(sides).set(id, side);
  const width = (pin: PinSide): number => total(columns.filter((c) => next.get(c.id) === pin));
  const [startSticks, endSticks] = sticking(width('start'), width('end'), widthRem);
  return side === 'start' ? !startSticks : !endSticks;
}

/** The ids of `ids` on the same side as `id`, for the move functions (D6). */
export function groupOf(
  ids: readonly string[],
  sides: ReadonlyMap<string, WjGridPin>,
  id: string,
): ReadonlySet<string> {
  const side = groupKey(sides.get(id));
  return new Set(ids.filter((other) => groupKey(sides.get(other)) === side));
}

/** Whether the start and the end side stick, by their widths and the grid's (D5). */
function sticking(start: number, end: number, widthRem: number): [boolean, boolean] {
  const limit = widthRem * PIN_SHARE;
  const endSticks = start + end <= limit;
  return [endSticks || start <= limit, endSticks];
}

function total(columns: readonly PinnedColumn[]): number {
  return columns.reduce((sum, c) => sum + c.width, 0);
}

function groupKey(pin: WjGridPin | undefined): WjGridPin {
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
