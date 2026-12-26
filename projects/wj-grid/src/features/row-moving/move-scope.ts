import type { Signal } from '@angular/core';
import type { RowPlace, RowPlaces } from '../../core/logic/row-places';
import type { WjGridRowsMove } from '../../core/model/wj-grid-rows-move';

/** What moves: the key of the row whose handle started it, and those of all that move. */
export interface HeldRows {
  readonly held: unknown;
  /** In a tree without those under another one, which go along. */
  readonly moved: ReadonlySet<unknown>;
}

/** Where rows are in a group or under a row, from 1; `total` is `null` when nobody knows. */
export interface PositionWithin {
  readonly position: number;
  readonly total: number | null;
  /** The name of the group or row; `null` at the top of a tree. */
  readonly label: string | null;
}

/** The rows of a page as a move sees them: flat or in groups (`MovableRows`), or in a tree. */
export interface MoveScope<T> {
  /** The app's rows of the page, and those that closed ones hide, by key, as displayed. */
  readonly byKey: Signal<ReadonlyMap<unknown, T>>;
  /** Of some rows, those that move by themselves. */
  movedOf(keys: readonly unknown[]): ReadonlySet<unknown>;
  /** Tells whether a row goes when some move: it is one, or is under one. */
  whichGo(moved: ReadonlySet<unknown>): (key: unknown) => boolean;
  /** The rows that leave the grid with some: in a tree with all that is under them. */
  leaving(moved: ReadonlySet<unknown>): readonly T[];
  /** Where they can go; `null` when they cannot. */
  placesFor(rows: HeldRows): RowPlaces | null;
  /** What to ask the app, but for the rows. */
  requestFor(place: RowPlace, moved: ReadonlySet<unknown>): Omit<WjGridRowsMove<T>, 'rows'>;
  /** `null` when only the page says it: in flat rows. */
  positionOf(place: RowPlace, rows: HeldRows): PositionWithin | null;
  /** Whether the rows are at a place now. */
  areAt(place: RowPlace, moved: ReadonlySet<unknown>): boolean;
}

/** The rows with some keys, as displayed. */
export function rowsWith<T>(
  byKey: ReadonlyMap<unknown, T>,
  keys: ReadonlySet<unknown>,
): readonly T[] {
  return [...byKey].filter(([key]) => keys.has(key)).map(([, row]) => row);
}
