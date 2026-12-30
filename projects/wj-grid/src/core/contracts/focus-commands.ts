import type { Signal } from '@angular/core';
import type { ActiveCell, GridPosition } from '../logic/grid-navigation';

/** How the grid scrolls a cell it moved focus to into view (#270, D9). */
export type Reveal = 'top' | 'nearest' | 'bottom';

/** How `activate` changes focus besides the active cell. */
export interface ActivateOptions {
  /**
   * How the next `sync()` scrolls the cell into view: `'top'` and `'bottom'` show the start or
   * the end of the data first (Ctrl+Home, Ctrl+End); `null` (the default) leaves the scroll.
   */
  readonly reveal?: Reveal | null;
  /** With `reveal`: the column whose value is shown, as a card may be taller than the grid (#882). */
  readonly revealedColumn?: string | null;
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
  /** Makes the cell of a shown column in the filter row active (#273). */
  activateFilter(columnId: string, options?: ActivateOptions): void;
  /** The element DOM focus belongs on: the active cell's, or the state cell of the cards (#328). */
  focusTarget(): HTMLElement | null;
  /** Marks the grid as holding focus again, nothing else. */
  reclaim(): void;
  /** Whether the grid holds DOM focus. */
  holds(): boolean;
  /** Enters interaction mode on `cell`. */
  openCellAt(cell: HTMLElement): void;
  /** Leaves interaction mode. */
  closeCell(): void;
}
