import { type DataItem, GroupRow, isAppRow } from './group-rows';

/** The narrowest column of numbers, in rem: as wide as one of checkboxes. */
const MIN_WIDTH = 3;

/** A digit of the widest font a system gives, in rem, with a little room: DejaVu Sans has 0.636. */
const CHARACTER_WIDTH = 0.65;

/** The padding of a cell, on both sides, in rem. */
const PADDING = 1.5;

/** The numbers of the shown rows. */
export interface RowNumbering {
  /** By place on all the pages; `null` for a row without a number. */
  readonly numbers: readonly (number | null)[];
  /** The number of the last row, shown or in what is closed. */
  readonly last: number;
}

/** What a tree says of its rows. */
export interface NumberedTree<T> {
  /** Whether a row is there only for those under it: the filters leave it out. */
  isContext(row: T): boolean;
  /** How many rows a closed one hides; 0 for an open one. */
  countUnder(row: T): number;
}

/**
 * The position of each shown row among the rows that pass the filters, as if every group and every
 * row of a tree were open (#883, D2): closed ones leave a jump, and the rest keeps its numbers.
 */
export function rowNumbers<T>(items: readonly DataItem<T>[], tree: NumberedTree<T>): RowNumbering {
  /** Where the groups around the row end, the outermost first. */
  const ends: number[] = [];
  let last = 0;
  const leaveGroups = (level: number): void => {
    while (ends.length >= level) {
      // More rows than the counts say, when those of a server do not add up.
      last = Math.max(last, ends.pop()!);
    }
  };
  const numbers = items.map((item) => {
    if (item instanceof GroupRow) {
      leaveGroups(item.level);
      ends.push(last + Math.max(item.count, item.rows.length));
      return null;
    }
    if (!isAppRow(item)) {
      return null;
    }
    const number = tree.isContext(item) ? null : ++last;
    last += tree.countUnder(item);
    return number;
  });
  leaveGroups(1);
  return { numbers, last };
}

/** The width of a column whose largest number is written so, in rem (#883, D4). */
export function numberWidth(largest: string): number {
  return Math.max(MIN_WIDTH, largest.length * CHARACTER_WIDTH + PADDING);
}
