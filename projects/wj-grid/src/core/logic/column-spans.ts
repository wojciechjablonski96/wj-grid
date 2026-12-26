import { isControlColumn } from './control-columns';
import { type BodyColumn, bodyColumns } from './body-columns';
import {
  type GridDims,
  type GridPosition,
  type KeyMods,
  RESERVED,
  nextCell,
} from './grid-navigation';
import type { PinSide } from './pin-layout';
import type { WjGridResolvedColumn } from './resolve-column';

/** The columns one cell of a row stands for, by place; its own is the first (#288, D4). */
export interface ColumnSpan {
  readonly first: number;
  readonly last: number;
}

/** A row whose cells each stand for one column. */
export const NO_SPANS: readonly ColumnSpan[] = [];

/** What ends a span besides the columns the app names. */
export interface SpanLimits {
  /** The places of the columns whose cells may cover others in this row. */
  readonly spanning: readonly number[];
  /** The side a column is stuck to. */
  sideOf(column: number): PinSide | undefined;
}

/** The cells of `row` that cover others, from the start on. A covered cell covers nothing. */
export function spansIn<T>(
  row: T,
  columns: readonly WjGridResolvedColumn<T>[],
  limits: SpanLimits,
): readonly ColumnSpan[] {
  const spans: ColumnSpan[] = [];
  for (const first of limits.spanning) {
    const isCovered = first <= (spans.at(-1)?.last ?? -1);
    const last = isCovered ? first : lastCovered(row, first, columns, limits);
    if (last > first) {
      spans.push({ first, last });
    }
  }
  return spans.length > 0 ? spans : NO_SPANS;
}

/** The last of the columns that follow `first` without a gap and are named by it. */
function lastCovered<T>(
  row: T,
  first: number,
  columns: readonly WjGridResolvedColumn<T>[],
  { sideOf }: SpanLimits,
): number {
  const named = columns[first].source.spanColumns?.(row) ?? [];
  const canCover = (column: number): boolean =>
    column < columns.length &&
    named.includes(columns[column].id) &&
    !isControlColumn(columns[column].source) &&
    sideOf(column) === sideOf(first);
  let last = first;
  while (canCover(last + 1)) {
    last++;
  }
  return last;
}

/** What the cell at a place stands for. */
export function spanOver(spans: readonly ColumnSpan[], column: number): ColumnSpan {
  return spans.find((span) => isInSpan(span, column)) ?? { first: column, last: column };
}

export function isInSpan({ first, last }: ColumnSpan, column: number): boolean {
  return column >= first && column <= last;
}

/**
 * What a row with `spans` renders (D6), from what one without renders: each cell that stands for a
 * column drawn there, and gaps for the rest.
 */
export function spannedColumns(
  ids: readonly string[],
  widths: readonly number[],
  drawn: readonly BodyColumn[],
  spans: readonly ColumnSpan[],
): readonly BodyColumn[] {
  const cells = ids
    .map((_, column) => spanOver(spans, column))
    .filter(({ first }, column) => first === column);
  const isDrawn = (span: ColumnSpan): boolean =>
    drawn.some((item) => item.kind === 'cell' && isInSpan(span, item.position));
  return bodyColumns(
    cells.map(({ first }) => ids[first]),
    cells.map((span) => widthOf(span, widths)),
    { first: 0, end: 0 },
    new Set(cells.filter(isDrawn).map(({ first }) => ids[first])),
  ).map((item) =>
    item.kind === 'cell' ? { ...item, position: cells[item.position].first } : item,
  );
}

/** The width of the columns a cell stands for. */
export function widthOf({ first, last }: ColumnSpan, widths: readonly number[]): number {
  return widths.slice(first, last + 1).reduce((sum, width) => sum + width, 0);
}

function isPosition(target: GridPosition | typeof RESERVED | null): target is GridPosition {
  return target !== null && target !== RESERVED;
}

/**
 * Where a key goes, as {@link nextCell}, among cells that may stand for several columns (D7): Left
 * and Right go on from the side of the cell, and stop in the own column of the one they reach. Other
 * keys keep the column, covered or not. In a cell over the whole row no key goes sideways.
 */
export function nextCellOver(
  from: GridPosition,
  key: string,
  mods: KeyMods,
  dims: GridDims,
  spanAt: (row: number, column: number) => ColumnSpan,
): GridPosition | typeof RESERVED | null {
  const span = spanAt(from.row, from.column);
  if (key !== 'ArrowLeft' && key !== 'ArrowRight') {
    const next = nextCell(from, key, mods, dims);
    // A cell over the whole row has no other column to go to, and keeps that of the focus (D10).
    const isOnlyCell = span.first === 0 && span.last === dims.columnCount - 1;
    const isStill = isOnlyCell && isPosition(next) && next.row === from.row;
    return isStill ? from : next;
  }
  const isForward = (key === 'ArrowRight') !== dims.rtl;
  const side = isForward ? span.last : span.first;
  const target = nextCell({ row: from.row, column: side }, key, mods, dims);
  if (!isPosition(target)) {
    return target;
  }
  const isAtEnd = isInSpan(span, target.column);
  return isAtEnd ? from : { row: target.row, column: spanAt(target.row, target.column).first };
}
