import type { Box } from '../logic/placement';

/** What `MenuPress` reads of the grid and calls on other owners (ADR-0007). */
export interface MenuPressPort {
  readonly host: HTMLElement;
  /** The cell, header or group cell of an event, if it is one of this grid's. */
  ownFocusTarget(target: EventTarget | null): HTMLElement | null;
  /** Opens the menu of a cell at a point, or under it; `false` when it has none. */
  openMenu(cell: HTMLElement, point: Box | null): boolean;
  /** A menu or a dialog of the grid is open. */
  isCovered(): boolean;
  /** The click after this press does not act. */
  swallowClick(): void;
}
