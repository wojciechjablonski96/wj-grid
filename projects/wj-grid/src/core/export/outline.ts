import type { WjGridTableRow } from '../model/wj-grid-table';

/** On paper deeper rows are no further in, or the first column would have no room for its text. */
export const DEEPEST_INDENT = 10;
/** On paper, in points: how much further in a level is. */
export const LEVEL_SPACE = 8;
/** On paper, in points: the space at each side of a text. */
export const SIDE_SPACE = 4;

/** Where a row is among those that open and close. */
export interface OutlinePlace {
  readonly level: number;
  /** One around it is closed. */
  readonly isHidden: boolean;
  /** It hides the rows under it. */
  readonly isClosed: boolean;
}

/** Which rows are in others, and hidden as one around them is closed; asked in their order. */
export class Outline {
  /** The level of the outermost closed row around the next ones. */
  private closed = Infinity;

  /** Rows on the level `deepest` or below cannot close. */
  constructor(private readonly deepest = Infinity) {}

  placeOf(row: WjGridTableRow): OutlinePlace {
    // The totals of a closed group are in its footer alone: it is beside the group, not in it.
    const level = row.kind === 'footer' ? row.level - 1 : row.level;
    if (level <= this.closed) {
      this.closed = Infinity;
    }
    const isHidden = this.closed !== Infinity;
    const isClosed = !row.isOpen && level < this.deepest;
    if (isClosed && !isHidden) {
      this.closed = level;
    }
    return { level, isHidden, isClosed };
  }
}

/** A row about others, or beside them, written in bold. */
export function isSummary({ kind }: WjGridTableRow): boolean {
  return kind === 'group' || kind === 'footer' || kind === 'pinned';
}

/** Its label is a header; that of an inner group would be one for the groups after it too. */
export function isOutermostGroup({ kind, level }: WjGridTableRow): boolean {
  return kind === 'group' && level === 0;
}

/** A label alone at the end of a sheet says nothing. */
export function holdsNext(row: WjGridTableRow, next: WjGridTableRow | undefined): boolean {
  return row.kind === 'group' && next !== undefined && next.level > row.level;
}
