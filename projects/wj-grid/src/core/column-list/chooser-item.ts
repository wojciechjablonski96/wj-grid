/** One declared column in the chooser's list, in the grid's effective order. */
export interface ChooserRow {
  readonly id: string;
  readonly header: string;
  /**
   * Shown, or would be shown: the user's choice, or the declared visibility. A column its group's
   * state hides reads unchecked (#450, D5).
   */
  readonly checked: boolean;
  /** What the box does: see {@link ChooserBoxAction}. */
  readonly boxAction: ChooserBoxAction;
  /**
   * Why the row reads as it does: `hideBelow` hides it, its group's state hides it (#264), or it
   * cannot be hidden.
   */
  readonly reason: 'cannot-hide' | 'space' | 'collapsed' | null;
  /** The physical edge the column sticks to, when it is pinned. */
  readonly pinned: 'left' | 'right' | null;
  /** The column's filter in words, or null (#273, D4). */
  readonly filter: string | null;
  /** 1-based place in the list, and the list's length. */
  readonly position: number;
  readonly count: number;
  /**
   * Whether Move up and Move down can go one place: moves stay inside the column's pin side and
   * never split or enter a kept group (#447).
   */
  readonly up: ChooserStep;
  readonly down: ChooserStep;
}

/**
 * What a column's box does (#450, D5): `toggle` shows or hides the column, `reveal` shows a column
 * its group's state hides by opening or closing the group, `none` nothing (it cannot be hidden).
 */
export type ChooserBoxAction = 'toggle' | 'reveal' | 'none';

/** The row above a run of a group's adjacent columns in the chooser's list (#450, D1). */
export interface ChooserGroupRow {
  /** Unique in the list: the group and the run's first column. */
  readonly key: string;
  readonly groupId: string;
  readonly originId: string;
  readonly header: string;
  /** 0 for a top-level group. */
  readonly depth: number;
  /** Over the group's counted members, all runs included (D4); the same on each of its rows. */
  readonly state: 'checked' | 'unchecked' | 'mixed';
  /**
   * Why its box shows and hides nothing (D4): the groups around its columns hide all of them
   * (#888, D8), or none of them can be hidden. `null` when the box does something.
   */
  readonly reason: 'cannot-hide' | 'collapsed' | null;
  /** Whether Move up and Move down can move the run one place as a block (D6). */
  readonly up: ChooserStep;
  readonly down: ChooserStep;
}

/** A group row with its run. */
export interface ChooserGroupItem {
  readonly kind: 'group';
  readonly row: ChooserGroupRow;
  readonly children: readonly ChooserItem[];
}

/** An entry of the chooser's list: a column, or a group row with its run. */
export type ChooserItem = { readonly kind: 'column'; readonly row: ChooserRow } | ChooserGroupItem;

/** One move button of a row. */
export interface ChooserStep {
  /** There is a legal place in that direction. */
  readonly possible: boolean;
  /** The header of the kept group that stops the move, or null (the side's edge stops it). */
  readonly keptIn: string | null;
}

export type ChooserDirection = 'up' | 'down';
