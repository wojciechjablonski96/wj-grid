import type { WjGridRowsMove } from './wj-grid-rows-move';

/** A grid among those that give rows to each other (#289): see `rowExchange`. */
export interface WjGridRowExchange {
  /** The grids with the same `group` give rows to each other: theirs must have the same type. */
  readonly group: string;
  /** Tells this grid from the others of the group. */
  readonly id: string;
  /** The name of this grid for the user, as in "Move to {label}". */
  readonly label: string;
}

/**
 * Rows of another grid that the user wants in this one (#289). Write both lists at once: here with
 * {@link wjGridMoveRows}, there without `rows`. Then write `changes`, which put them in their group.
 * From a tree, `rows` also has all that is under the moved ones: `parent` is for those whose own
 * parent is not in `rows`, and the others keep theirs.
 */
export interface WjGridRowsReceive<T> extends WjGridRowsMove<T> {
  /** The `id` of the grid the rows are in. */
  readonly from: string;
}
