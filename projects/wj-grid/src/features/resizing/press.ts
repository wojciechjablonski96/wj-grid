import type { CellEdges } from './resize-widths';
import type { ResizeSubject } from './resize-subject';
import type { UserScroll } from './user-scroll';

/**
 * A pointer pressed on a resize handle: Pressed, then Dragging once it moved far enough. The
 * fields a pointer move updates are writable: the press is written in place on every move rather
 * than copied, and never leaves `HandleDrag`.
 */
export interface Press {
  readonly subject: ResizeSubject;
  readonly pointerId: number;
  readonly startX: number;
  /** Where the header cell sat at the press; null when it was not shown. */
  readonly cellEdges: CellEdges | null;
  /** How far the header cell went from there with the scroll; null when it is stuck. */
  readonly scroll: UserScroll | null;
  readonly handle: HTMLElement;
  /** The pending animation frame of a drag, or 0. */
  frame: number;
  lastX: number;
  dragging: boolean;
  /** Removes the gesture's listeners. */
  readonly detach: () => void;
}
