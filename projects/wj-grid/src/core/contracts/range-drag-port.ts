import type { CellPlace } from '../logic/cell-range';
import type { CellRangeCommands } from './cell-selection-port';
import type { GestureCommands } from './gesture-commands';
import type { TooltipCommands } from './tooltip-commands';

/** The data cell under a pointer, and the scroll at the edges, for the drags over cells. */
export interface PointerCellCommands {
  /** The data cell nearest a point of the viewport; `anchor` is where the drag started. */
  nearest(x: number, y: number, anchor: CellPlace): CellPlace | null;
  /** Scrolls the grid when the point is at an edge, by the time since the last frame. */
  scrollAtEdge(x: number, y: number, anchor: CellPlace, elapsedMs: number): void;
}

/** What every drag of the mouse over cells reads and calls (`CellDrag`). */
export interface CellDragPort {
  readonly host: HTMLElement;
  readonly cells: PointerCellCommands;
  readonly gestures: Pick<GestureCommands, 'busy'>;
  readonly gate: { swallowNext(): void };
  readonly cellTooltip: Pick<TooltipCommands, 'hideTooltip'>;
}

/** What `RangeDrag` reads of the grid and calls on other owners (ADR-0007). */
export interface RangeDragPort extends CellDragPort {
  readonly selection: CellRangeCommands;
}
