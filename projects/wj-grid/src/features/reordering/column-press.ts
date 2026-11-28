import { HeaderBounds } from '../../core/logic/column-order';

/**
 * A mouse pressed on a header (#262, § 9): Pressed, then Dragging once it moved far enough. The
 * fields a pointer move or a frame updates are writable, as in `Press`; it never leaves
 * `ColumnDrag`.
 */
export interface ColumnPress {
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
   * The shown headers of the column's pin group (#263, § 8), measured once when the drag starts:
   * in content coordinates, or in visible-box coordinates for a stuck group, which never scrolls.
   */
  bounds: readonly HeaderBounds[];
  /** Whether the column's group is stuck when the drag starts. */
  stuck: boolean;
  /** Removes the gesture's listeners from the header. */
  readonly detach: () => void;
}
