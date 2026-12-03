import type { MoveUnit, Placement } from '../../core/logic/column-moves';
import type { HeaderBounds } from '../../core/logic/column-order';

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
  /** The pending animation frame of a drag, or 0. */
  frame: number;
  /** The time of the last frame of a drag, to scale the edge scroll. */
  lastTime: number;
  dragging: boolean;
  /**
   * The shown headers of the column's pin side, measured once when the drag starts:
   * in content coordinates, or in visible-box coordinates for a stuck side, which never scrolls.
   */
  bounds: readonly HeaderBounds[];
  /** The unit's legal places when the drag starts (#447, D4). */
  placements: readonly Placement[];
  /** Whether the column's pin side is stuck when the drag starts. */
  stuck: boolean;
  /** Removes the gesture's listeners from the header. */
  readonly detach: () => void;
}
