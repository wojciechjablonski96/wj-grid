import type { Signal } from '@angular/core';
import type { ActiveCell, GridPosition } from '../logic/grid-navigation';

/** How `activate` changes focus besides the active cell. */
export interface ActivateOptions {
  /** How the next `sync()` scrolls the cell into view; `null` (the default) leaves the scroll. */
  readonly reveal?: 'top' | 'nearest' | null;
  /** The grid takes DOM focus back on the next `sync()`, as when focus was in a menu. */
  readonly claimFocus?: boolean;
  /** The user moved the cell (keys): recovery after a data change follows it. */
  readonly moved?: boolean;
}

/** What `GridFocus` lets the other owners read and do: it is the only writer of focus state. */
export interface FocusCommands {
  /** The active cell. */
  readonly active: Signal<ActiveCell | null>;
  /** Makes the cell at `position` active, in navigation mode. */
  activate(position: GridPosition, options?: ActivateOptions): void;
  /** Makes the group cell of `groupId` over `originColumnId` active (#264). */
  activateGroup(groupId: string, originColumnId: string, options?: ActivateOptions): void;
  /** Marks the grid as holding focus again, nothing else. */
  reclaim(): void;
  /** Whether the grid holds DOM focus. */
  holds(): boolean;
  /** Enters interaction mode on `cell`. */
  openCellAt(cell: HTMLElement): void;
  /** Leaves interaction mode. */
  closeCell(): void;
}
