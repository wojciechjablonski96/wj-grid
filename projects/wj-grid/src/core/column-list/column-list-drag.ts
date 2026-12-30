import type { ChooserNode } from '../logic/chooser-tree';
import type { MoveUnit } from '../logic/column-moves';
import type { MoveTarget } from '../logic/column-order';

/** A place of a unit, and the list as it would be with the unit there (#858). */
export interface ListPlace {
  /** `null` is the place it has. */
  readonly target: MoveTarget | null;
  readonly tree: readonly ChooserNode[];
}

/** What a drag in the list asks of its owner (#858, D2). The same object for the owner's life. */
export interface ColumnListDrag {
  /** The places `unit` can go, in list order; empty when it can no longer be moved. Reads signals. */
  placesOf(unit: MoveUnit): readonly ListPlace[];
  /** The user let go of `unit` at `target`, or left it where it is with `null`. */
  drop(unit: MoveUnit, target: MoveTarget | null): void;
}
