import type { Signal } from '@angular/core';
import type { GestureCommands } from './gesture-commands';
import type { ExchangeGrid } from '../services/row-exchanges';
import type { PointerDragPort } from './pointer-drag-port';

/** The data row a pointer is on. */
export interface PointedRow {
  /** Its place on the page. */
  readonly row: number;
  /** How far below its top the pointer is, in rem. */
  readonly offset: number;
}

/** The data row under a pointer, and the scroll at the top and the bottom. */
export interface PointerRowCommands {
  /** The data row nearest a height of the viewport. */
  nearestRow(y: number): PointedRow | null;
  /** Scrolls the grid up or down when the height is at an edge, by the time since the last frame. */
  scrollAtTopOrBottom(y: number, elapsedMs: number): void;
}

/** Where the data rows show, in px of the viewport. */
export interface RowBounds {
  readonly top: number;
  readonly bottom: number;
  /**
   * Where they end, which can be out of view: after the last row, or at the bottom of a view that a
   * few rows do not fill. What is drawn lower gives the grid more to scroll (#960).
   */
  readonly end: number;
}

/** Where the data rows are drawn, for one that follows the pointer (#947, D6). */
export interface DrawnRows {
  bounds(): RowBounds;
  /** The viewport y the data rows start at, in px. */
  dataTop(): number | null;
  /** The place of a row below that, with its open detail, in rem; `null` when it is not shown. */
  placeOf(key: unknown): { readonly top: number; readonly height: number } | null;
  /** The rows on the page, or their open details, with their keys. */
  drawn(part: 'row' | 'detail'): ReadonlyMap<Element, unknown>;
}

/** A point of the viewport, in px. */
export interface ViewportPoint {
  readonly x: number;
  readonly y: number;
}

/** Where a drag is, for the place it means. */
export interface PointerOnRow {
  /** The place of the row on the page. */
  readonly row: number;
  /** How far below its top, as a part of its height; more than 1 on its open detail. */
  readonly part: number;
  /** How far from where it was pressed, in rem, towards the end of the line: a level in a tree. */
  readonly aside: number;
}

/** What `RowDrag` calls to move rows: `RowMoving`, which alone tells the app (#289, D8). */
export interface RowMoveCommands {
  /** The place on the page of the row a cell is in; `null` for the header and pinned rows. */
  dataRowOf(cell: HTMLElement): number | null;
  /** Whether the row at a place of the page can be dragged now. */
  canDrag(row: number): boolean;
  /** Takes the row up, with those that go with it. */
  takeUp(row: number): void;
  /** Whether rows are still held: they end when one goes, or a sort comes. */
  isHeld(): boolean;
  placeOn(point: PointerOnRow): void;
  /** Whether there is another grid that takes rows: then a release on none moves nothing. */
  canGive(): boolean;
  leaveGrids(): void;
  /** The other grid at a point of the viewport that takes the rows. */
  gridAt(x: number, y: number): ExchangeGrid | null;
  /** The rows are over another grid, at a height of the viewport. */
  offerTo(grid: ExchangeGrid, y: number): void;
  /** Moves the rows to the place, or gives up. */
  letGo(how: 'commit' | 'cancel'): void;
  /** Gives up without a word. */
  drop(): void;
}

/** What `RowDrag` reads of the grid and calls on other owners (ADR-0007). */
export interface RowDragPort extends PointerDragPort {
  /** Whether a gesture runs, other than the move mode: a drag takes its place. */
  readonly gestures: Pick<GestureCommands, 'busy'>;
  readonly rows: PointerRowCommands;
  readonly drawnRows: DrawnRows;
  readonly moving: RowMoveCommands;
  isRtl(): boolean;
  readonly rootFontSize: Signal<number>;
  keyAt(row: number): unknown;
  /** The height of a row without its open detail, in rem. */
  heightOf(row: number): number;
  /** Runs something once, after the next render. */
  afterRender(run: () => void): void;
}
