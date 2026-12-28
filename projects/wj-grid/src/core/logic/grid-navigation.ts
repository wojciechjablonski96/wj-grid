/**
 * The grid's keyboard model and focus recovery: pure functions over row and column indices, so
 * they work on all rows, rendered or not.
 *
 * Logical rows: 0 is the header row, then the top rows, the data rows and the bottom rows, in
 * display order (`row-sections.ts`). With one header row, logical row `r` is `aria-rowindex`
 * `r + 1`.
 */

import type { WjGridLayout } from '../model/wj-grid-layout';
import { clamp } from './clamp';
import {
  lastRow,
  placeOf,
  type RowCounts,
  type RowPlace,
  type RowSection,
  rowOf,
} from './row-sections';

/** Navigation moves between cells; interaction keeps the keys inside a cell's widgets. */
export type GridMode = 'navigation' | 'interaction';

export interface GridPosition {
  /** 0 is the header row. */
  readonly row: number;
  readonly column: number;
}

/** A leaf header or a body cell as the active cell: logical row 0 is the leaf header row. */
export interface CellFocus extends GridPosition {
  readonly kind: 'cell';
  /** The row's section and its index in it, built with `row` by {@link focusOn}. */
  readonly place: RowPlace;
  /** The row's key, `null` on the header row. */
  readonly rowKey: unknown;
  readonly columnId: string;
  readonly mode: GridMode;
}

/**
 * A group cell as the active cell (#264, D2): its group and the origin column, one of the
 * columns the active fragment spans. A group cell has no interaction mode.
 */
export interface GroupFocus {
  readonly kind: 'group';
  readonly groupId: string;
  readonly originColumnId: string;
  readonly mode: 'navigation';
}

/**
 * A cell of the filter row as the active cell (#273, D14): its column, and the column's place among
 * the shown ones. It has no logical row: the leaf header stays 0 and the first body row 1.
 */
export interface FilterFocus {
  readonly kind: 'filter';
  readonly columnId: string;
  readonly column: number;
  readonly mode: GridMode;
}

/**
 * The detail of a row as the active cell (#287, D5): the row is that of its master, and the column
 * the one focus came from, which it goes back to.
 */
export interface DetailFocus extends Omit<CellFocus, 'kind'> {
  readonly kind: 'detail';
}

/** The active cell: the grid's single Tab stop, whether or not the grid has focus. */
export type ActiveCell = CellFocus | GroupFocus | FilterFocus | DetailFocus;

/**
 * The focus as one on a row, for what asks for the row and not for its cell: a detail is a part of
 * its row (#287). `null` for a group or a filter cell.
 */
export function rowOfFocus(active: ActiveCell | null): CellFocus | DetailFocus | null {
  return active?.kind === 'cell' || active?.kind === 'detail' ? active : null;
}

/** The keys of each section, in display order. */
export interface RowKeys {
  readonly top: readonly unknown[];
  readonly data: readonly unknown[];
  readonly bottom: readonly unknown[];
  /**
   * The key of the group row that stands for a data row, or a group, that is in a closed group
   * (#285); `null` when it is in none. Without groups there is no such function.
   */
  readonly heirOf?: (key: unknown) => unknown;
}

/** The number of rows of each section: the lengths of its keys. */
export function countsOf(rowKeys: RowKeys): RowCounts {
  return { top: rowKeys.top.length, data: rowKeys.data.length, bottom: rowKeys.bottom.length };
}

export interface GridDims {
  /** Rows below the header, in every section; logical rows run from 0 to `rowCount`. */
  readonly rowCount: number;
  readonly columnCount: number;
  /** The first logical row there is: 0, the header (the default), or 1 in card layout (#328). */
  readonly firstRow?: number;
  /** The logical row a Page key moves to from `row`: down by 1, up by -1 (#268, D11). */
  pageTarget(row: number, direction: 1 | -1): number;
  readonly rtl: boolean;
}

/** The column a card's focus starts on: its place among the shown columns and its id (#328). */
export interface HomeColumn {
  readonly column: number;
  readonly columnId: string;
}

/** What {@link recoverFocus} needs to know of the layout; the default is a table. */
export interface FocusRecovery {
  readonly layout?: WjGridLayout;
  /** Card layout: the column of a user who has not moved yet; default the first shown one. */
  readonly home?: HomeColumn;
  /** Card layout: there were no rows until now, so an old index means nothing. */
  readonly parked?: boolean;
}

export interface KeyMods {
  readonly ctrl: boolean;
  readonly meta: boolean;
  readonly shift: boolean;
  readonly alt: boolean;
}

/** A key the grid keeps for a later phase: its default is prevented and nothing moves. */
export const RESERVED = 'reserved';

/** The first logical row of card layout, which has no header row. */
const FIRST_CARD = 1;

const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

/**
 * Where a key moves the active cell: a position, {@link RESERVED}, or `null` for a key the grid
 * leaves to the content, the browser and the OS. Ctrl means `ctrl || meta` on every platform.
 */
export function nextCell(
  pos: GridPosition,
  key: string,
  mods: KeyMods,
  dims: GridDims,
): GridPosition | typeof RESERVED | null {
  // The order is the contract (src/README.md, Keyboard contract): Alt leaves every key alone,
  // Space and Shift+arrows are reserved, other Shift keys and Ctrl keys only jump, then the moves.
  if (mods.alt) {
    return null;
  }
  const ctrl = mods.ctrl || mods.meta;
  if (isReservedKey(key, mods)) {
    return ctrl ? null : RESERVED;
  }
  if (mods.shift) {
    return null;
  }
  if (ctrl) {
    return ctrlJump(key, dims);
  }
  const firstRow = dims.firstRow ?? 0;
  const lastColumn = dims.columnCount - 1;
  const back = dims.rtl ? 1 : -1;
  switch (key) {
    case 'ArrowUp':
      return { row: Math.max(firstRow, pos.row - 1), column: pos.column };
    case 'ArrowDown':
      return { row: Math.min(dims.rowCount, pos.row + 1), column: pos.column };
    case 'ArrowLeft':
      return { row: pos.row, column: clamp(pos.column + back, 0, lastColumn) };
    case 'ArrowRight':
      return { row: pos.row, column: clamp(pos.column - back, 0, lastColumn) };
    case 'Home':
      return { row: pos.row, column: 0 };
    case 'End':
      return { row: pos.row, column: lastColumn };
    case 'PageDown':
      return { row: Math.min(dims.rowCount, dims.pageTarget(pos.row, 1)), column: pos.column };
    case 'PageUp':
      return { row: Math.min(dims.rowCount, dims.pageTarget(pos.row, -1)), column: pos.column };
    default:
      return null;
  }
}

/** Space and Shift+arrows, which the grid keeps for a later phase. */
function isReservedKey(key: string, mods: KeyMods): boolean {
  return key === ' ' || (mods.shift && ARROWS.has(key));
}

/**
 * Ctrl+Home goes to the first cell of the first row, the header or a card, Ctrl+End to the last
 * cell; other Ctrl keys are left.
 */
function ctrlJump(key: string, dims: GridDims): GridPosition | null {
  switch (key) {
    case 'Home':
      return { row: dims.firstRow ?? 0, column: 0 };
    case 'End':
      return { row: dims.rowCount, column: dims.columnCount - 1 };
    default:
      return null;
  }
}

/**
 * The active cell after the rows or the columns changed. A row is looked for by its key in its own
 * section, else kept at its old index clamped to the section; an emptied top section gives the
 * first data row, an emptied bottom section the last one, and no data rows give the header. The
 * column is found by its id, else clamped. `moved` tells whether the user has moved or focused a
 * cell yet: before that, rows arriving after an empty load take the active cell from the header to
 * row 1. The mode is kept only on the same section, row key and column id. Unchanged input returns
 * the same object. Card layout has rules of its own ({@link recoverCardFocus}).
 */
export function recoverFocus(
  active: CellFocus | null,
  rowKeys: RowKeys,
  columnIds: readonly string[],
  moved: boolean,
  recovery: FocusRecovery = {},
): CellFocus | null {
  if (columnIds.length === 0) {
    return null;
  }
  if (recovery.layout === 'cards') {
    const home = recovery.home ?? { column: 0, columnId: columnIds[0] };
    return recoverCardFocus(active, rowKeys, moved, home, recovery.parked ?? false);
  }
  const counts = countsOf(rowKeys);
  if (active === null) {
    return cellFocusAt(lastRow(counts) > 0 ? 1 : 0, 0, rowKeys, columnIds, 'navigation');
  }
  const row = recoveredRow(active, rowKeys, counts, moved);
  const column = recoveredColumn(active, columnIds);
  return settled(cellFocusAt(row, column, rowKeys, columnIds, 'navigation'), active);
}

/**
 * The active card after the rows, the columns or the layout changed (#328, D8). Without rows the
 * focus is parked: kept as it is, a header cell included. The header, and a parked card whose key
 * is gone, give the first card; any other card follows the rules of the table's rows. A card keeps
 * the table column it came from, and takes `home` until the user moves.
 */
function recoverCardFocus(
  active: CellFocus | null,
  rowKeys: RowKeys,
  moved: boolean,
  home: HomeColumn,
  parked: boolean,
): CellFocus | null {
  if (lastRow(countsOf(rowKeys)) === 0) {
    return active;
  }
  const row = active === null ? FIRST_CARD : recoveredCardRow(active, rowKeys, parked);
  const next = cardFocusAt(row, rowKeys, moved ? active : null, home);
  return active === null ? next : settled(next, active);
}

/** The first card from the header or a parked card that is gone, else the row the table finds. */
function recoveredCardRow(active: CellFocus, rowKeys: RowKeys, parked: boolean): number {
  const place = active.place;
  if (place.section === 'header') {
    return FIRST_CARD;
  }
  if (parked && !rowKeys[place.section].includes(active.rowKey)) {
    return FIRST_CARD;
  }
  return recoveredRow(active, rowKeys, countsOf(rowKeys), true);
}

/**
 * `next` in the mode of `active` on the same cell, else in navigation mode; `active` itself when
 * nothing changed.
 */
function settled(next: CellFocus, active: CellFocus): CellFocus {
  if (!isSameCell(next, active)) {
    return { ...next, mode: 'navigation' };
  }
  return isSamePosition(next, active) ? active : { ...next, mode: active.mode };
}

/**
 * The focus of the table cell at `row` and `column`, for `0 <= row <= lastRow(countsOf(rowKeys))`.
 */
export function cellFocusAt(
  row: number,
  column: number,
  rowKeys: RowKeys,
  columnIds: readonly string[],
  mode: GridMode,
): CellFocus {
  return focusOn(row, { column, columnId: columnIds[column] }, rowKeys, mode);
}

/**
 * The focus of the card at `row`, for a grid with rows (#328, D9). It keeps the table column of
 * `previous`, which a card does not show, so the user finds it again back in the table; without a
 * previous cell it takes `home`. The header row, which cards do not have, gives the first card.
 */
export function cardFocusAt(
  row: number,
  rowKeys: RowKeys,
  previous: ActiveCell | null,
  home: HomeColumn,
): CellFocus {
  const from = rowOfFocus(previous) ?? home;
  return focusOn(Math.max(FIRST_CARD, row), from, rowKeys, 'navigation');
}

/**
 * The one builder of cell foci, so `row` and `place` always agree: `place` and `rowKey` come from
 * `row` and the keys.
 */
function focusOn(
  row: number,
  { column, columnId }: HomeColumn,
  rowKeys: RowKeys,
  mode: GridMode,
): CellFocus {
  const place = placeOf(row, countsOf(rowKeys));
  return {
    kind: 'cell',
    row,
    column,
    place,
    rowKey: place.section === 'header' ? null : rowKeys[place.section][place.index],
    columnId,
    mode,
  };
}

/**
 * The header stays the header, unless rows arrived before the user moved; any other row is found
 * by its key in its own section, or by that of its group when it closed (#285), else kept at its
 * index clamped to that section.
 */
function recoveredRow(
  active: CellFocus,
  rowKeys: RowKeys,
  counts: RowCounts,
  moved: boolean,
): number {
  const place = active.place;
  if (place.section === 'header') {
    return !moved && lastRow(counts) > 0 ? 1 : 0;
  }
  const keys = rowKeys[place.section];
  if (keys.length === 0) {
    return rowNearEmptied(place.section, counts);
  }
  const own = keys.indexOf(active.rowKey);
  const isGone = own < 0 && place.section === 'data';
  const index = isGone ? keys.indexOf(rowKeys.heirOf?.(active.rowKey) ?? null) : own;
  return rowOf(place.section, index >= 0 ? index : Math.min(place.index, keys.length - 1), counts);
}

/** From an emptied section: the data row next to it, or the header without data rows. */
function rowNearEmptied(section: RowSection, counts: RowCounts): number {
  if (counts.data === 0) {
    return 0;
  }
  return rowOf('data', section === 'bottom' ? counts.data - 1 : 0, counts);
}

/** The column found by its id, else kept at its index clamped to the new count. */
function recoveredColumn(active: CellFocus, columnIds: readonly string[]): number {
  const index = columnIds.indexOf(active.columnId);
  return index >= 0 ? index : Math.min(active.column, columnIds.length - 1);
}

/** The same section, row key and column id: the cell may still have moved. */
function isSameCell(next: CellFocus, active: CellFocus): boolean {
  return (
    next.place.section === active.place.section &&
    next.rowKey === active.rowKey &&
    next.columnId === active.columnId
  );
}

/** The same row, column and index in the section: nothing to tell the active cell. */
function isSamePosition(next: CellFocus, active: CellFocus): boolean {
  return (
    next.row === active.row &&
    next.column === active.column &&
    placeIndex(next.place) === placeIndex(active.place)
  );
}

/** The index in the section, -1 on the header. */
function placeIndex(place: RowPlace): number {
  return place.section === 'header' ? -1 : place.index;
}
