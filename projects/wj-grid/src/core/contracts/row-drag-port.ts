import type { GestureCommands } from './gesture-commands';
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
  placeOnSide(row: number, side: 'upper' | 'lower'): void;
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
  readonly moving: RowMoveCommands;
  keyAt(row: number): unknown;
  /** The height of a row without its open detail, in rem. */
  heightOf(row: number): number;
}
