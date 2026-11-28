import { HeaderBounds, MoveTarget } from '../logic/column-order';

/**
 * How far a pointer pressed on a resize handle (#261, § 4.1) or a header (#262, § 9) moves before
 * it drags, in px.
 */
export const DRAG_THRESHOLD = 4;

/**
 * A pointer pressed on a resize handle: Pressed, then Dragging once it moved far enough. The
 * fields a pointer move updates are writable: the gesture is a plain field, written in place on
 * every move rather than copied.
 */
export interface Press {
  readonly columnId: string;
  readonly pointerId: number;
  readonly startX: number;
  /** The column's width when the press began, in rem, to cancel a drag. */
  readonly original: number;
  readonly handle: HTMLElement;
  /** The pending animation frame of a drag, or 0. */
  frame: number;
  lastX: number;
  dragging: boolean;
  /** Removes the gesture's listeners from the handle. */
  readonly detach: () => void;
}

/**
 * What the user is doing with a column (#262, D15): one gesture at a time, so a press on a
 * handle, resize mode and move mode never overlap. In move mode `target` is where the column is
 * shown until the mode ends, or null while it stays in place (D8).
 */
export type Gesture =
  | { readonly kind: 'idle' }
  | ({ readonly kind: 'resize-press' } & Press)
  | { readonly kind: 'resize-mode'; readonly columnId: string; readonly original: number }
  | { readonly kind: 'move-mode'; readonly columnId: string; readonly target: MoveTarget | null }
  | ({ readonly kind: 'move-press' } & ColumnPress);

/**
 * A mouse pressed on a header (#262, § 9): Pressed, then Dragging once it moved far enough. The
 * fields a pointer move or a frame updates are writable, as in `Press`.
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

export const IDLE: Gesture = { kind: 'idle' };
