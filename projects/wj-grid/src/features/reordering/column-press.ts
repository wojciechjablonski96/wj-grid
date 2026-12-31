import type { MoveUnit, Placement } from '../../core/logic/column-moves';
import type { HeaderBounds } from '../../core/logic/column-order';
import type { DragConditions } from './drag-conditions';

/**
 * A mouse pressed on a header: Pressed, then Dragging once it moved far enough. The
 * fields a pointer move or a frame updates are writable, as in `Press`; it never leaves
 * `ColumnDrag`.
 */
export interface ColumnPress {
  /** What the drag moves. */
  readonly unit: MoveUnit;
  /** The origin column: the header pressed, or the first shown column under a group cell. */
  readonly columnId: string;
  readonly pointerId: number;
  readonly startX: number;
  lastX: number;
  readonly header: HTMLElement;
  /** Removes the gesture's listeners: those of the header, then those of the grid. */
  detach: () => void;
  /** The drag it became, or null before the threshold. */
  drag: StartedDrag | null;
}

/** A press past the threshold, with what was measured then (#857, D2). */
export interface StartedDrag {
  /** The pending animation frame. */
  frame: number;
  /** The time of the last frame, to scale the edge scroll. */
  lastTime: number;
  /** The place the unit is shown at: one of the places of `conditions`. */
  placement: Placement;
  readonly conditions: DragConditions;
  /** The shown ids the drag moves. */
  readonly unitIds: ReadonlySet<string>;
  /**
   * The shown headers of the column's pin side: in content coordinates, or in visible-box
   * coordinates for a stuck side, which never scrolls.
   */
  readonly bounds: readonly HeaderBounds[];
  /** Whether the column's pin side is stuck. */
  readonly isStuck: boolean;
  /** The header row of the pressed cell: the cell itself may go with a render. */
  readonly row: HTMLElement;
  /**
   * The width of the content, in px. Not read during the drag: after another place is rendered, the
   * unit is for a moment as far from its new place as it was from the old one, and widens it.
   */
  readonly contentWidth: number;
  /** The width of the unit, in px. */
  readonly unitWidth: number;
  /** How far from the left edge of the unit the pointer holds it, in px. */
  readonly grabX: number;
}
