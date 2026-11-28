import type { KeyHandler, KeyOutcome } from './key-handler';

/**
 * How far a pointer pressed on a resize handle (#261, § 4.1) or a header (#262, § 9) moves before
 * it drags, in px.
 */
export const DRAG_THRESHOLD = 4;

/**
 * A feature that runs one kind of gesture (resize, move mode, column drag) and keeps its own
 * mode (ADR-0007). At most one owner is active at a time; the grid hands the active one its keys
 * and its share of the pointer, resize and focus events.
 */
export interface GestureOwner extends KeyHandler {
  /** Whether a gesture of this owner runs: reads the owner's signal. */
  isActive(): boolean;
  /** Ends the gesture: `cancel` never announces; `commit` announces as the commit path does. */
  end(how: 'commit' | 'cancel'): void;
  /** A press on the grid that no gesture started. Returns true when it placed something. */
  onPointerDownElsewhere(event: PointerEvent): boolean;
  /** The grid's box resized. Returns false when the grid must not measure now. */
  onHostResize(): boolean;
  /** Focus left the element it was on; `focused` is where it is now. */
  onFocusLeft(focused: Element | null, targetConnected: boolean): void;
  /** Whether the cell tooltip stays closed. Read on every owner, active or not. */
  suppressesTooltip(): boolean;
  /** The column of the running gesture, or null. */
  columnId(): string | null;
}

/** A `GestureOwner` whose hooks do nothing: each owner overrides what it uses. */
export abstract class GestureOwnerBase implements GestureOwner {
  abstract isActive(): boolean;

  abstract end(how: 'commit' | 'cancel'): void;

  abstract onKey(event: KeyboardEvent, cell: HTMLElement): KeyOutcome;

  abstract columnId(): string | null;

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the signature owners override
  onPointerDownElsewhere(_event: PointerEvent): boolean {
    return false;
  }

  onHostResize(): boolean {
    return true;
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the signature owners override
  onFocusLeft(_focused: Element | null, _targetConnected: boolean): void {
    // Nothing by default.
  }

  suppressesTooltip(): boolean {
    return false;
  }
}
