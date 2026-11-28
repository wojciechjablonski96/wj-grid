import type { Signal } from '@angular/core';
import type { GestureOwner } from './gesture-owner';

/** What `GestureList` lets the features read and do: which gesture runs, and the one exit. */
export interface GestureCommands {
  /** The owner whose gesture runs, or null. */
  readonly current: Signal<GestureOwner | null>;
  /** Whether a gesture runs. */
  readonly busy: Signal<boolean>;
  /** Whether any owner keeps the cell tooltip closed. */
  readonly tooltipSuppressed: Signal<boolean>;
  /** Ends the running gesture: `commit` keeps what it shows, `cancel` drops it silently. */
  endGesture(how: 'commit' | 'cancel'): void;
}
