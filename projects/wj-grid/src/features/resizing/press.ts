/**
 * A pointer pressed on a resize handle: Pressed, then Dragging once it moved far enough. The
 * fields a pointer move updates are writable: the press is written in place on every move rather
 * than copied, and never leaves `ColumnResizing`.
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
