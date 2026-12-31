import type { Signal } from '@angular/core';
import type { TreePageRow } from '../logic/tree-places';
import type { TreeRow } from '../logic/row-tree';

/** What `MovableTree` reads of the grid (ADR-0007, #289). */
export interface MovableTreePort<T> {
  readonly tree: {
    readonly isOn: Signal<boolean>;
    /** A row, whether shown or not. */
    nodeWith(key: unknown): TreeRow<T> | null;
    /** The row that the row for missing ones is under; `null` for another key (#885). */
    rowOfGap(key: unknown): TreeRow<T> | null;
    /** The rows with a parent, or at the top, that the filters leave. */
    siblingsUnder(parent: TreeRow<T> | null): readonly TreeRow<T>[];
    /** All the rows under one that the filters leave, whether open or not, as displayed. */
    allUnder(node: TreeRow<T>): readonly TreeRow<T>[];
    isOpen(key: unknown): boolean;
    /** Whether some rows under one, or at the top, are not here yet. */
    isPartial(parent: TreeRow<T> | null): boolean;
    /** A shown row by its place on all pages; `null` after the last, and for missing rows. */
    shownAt(index: number): TreePageRow<T> | null;
  };
  /** How many rows are on the pages before. */
  rowsBefore(): number;
  /** The keys of the rows of the page. */
  readonly keys: Signal<readonly unknown[]>;
  nameOf(row: T): string;
}
