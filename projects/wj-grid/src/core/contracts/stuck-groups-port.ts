import type { Signal } from '@angular/core';
import type { DataItem } from '../logic/group-rows';

/** What `StuckGroups` reads of the grid (ADR-0007, #285); heights and positions are in rem. */
export interface StuckGroupsPort<T> {
  /** The rows of the page, in display order. */
  readonly items: Signal<readonly DataItem<T>[]>;
  readonly isGrouped: Signal<boolean>;
  /** The header stays at the top while the rows scroll in the grid: group rows may stay under it. */
  readonly canStick: Signal<boolean>;
  /** The scroll position in the data rows, and their height in view. */
  readonly scrollTop: Signal<number>;
  readonly bodyInView: Signal<number>;
  /** The height of a row of the density. */
  readonly rowBase: Signal<number>;
  offsetOf(index: number): number;
  indexAt(top: number): number;
  /** Scrolls the data rows. */
  scrollTo(top: number): void;
}
