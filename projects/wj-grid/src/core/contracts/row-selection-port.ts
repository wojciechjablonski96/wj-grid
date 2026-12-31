import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { RowCounts } from '../logic/row-sections';
import type { WjGridRowSelection } from '../model/wj-grid-row-selection';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { FocusCommands } from './focus-commands';

/** A row that selects others: that of a group, or a row of a tree. */
export interface SelectableGroup {
  /** The keys it selects: of its rows that pass the filters; made at each call. */
  keys(): readonly unknown[];
  /** A range takes them one by one, as they are shown too: the row adds only itself. */
  readonly isSpread: boolean;
  /** A row of the app in a tree (#286, D9), which is among what it selects if it passes too. */
  readonly isInTree: boolean;
  /** Whether it can select them, and not only unselect: a server may have others (#785, D9). */
  readonly isComplete: boolean;
}

/** The rows at any depth under those of a tree that pass the filters (#286, D9). */
export interface SelectableTree {
  /** How many each row has, by its key; not there without any. */
  readonly countsUnder: Signal<ReadonlyMap<unknown, number>>;
  /** The same for some of the rows only. */
  countsUnderOf(keys: ReadonlySet<unknown>): ReadonlyMap<unknown, number>;
  /** Some rows, all those above them, and those of `selected` that are under them (#885, D13). */
  goingWith(keys: readonly unknown[], selected: readonly unknown[]): ReadonlySet<unknown>;
}

/** How many of some rows are selected. */
export type SelectedPart = 'all' | 'some' | 'none';

/** What `RowSelection` reads and calls (ADR-0007); the `selectedKeys` model is an argument. */
export interface RowSelectionPort {
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announceLater'>;
  readonly focus: Pick<FocusCommands, 'active' | 'activate' | 'holds'>;
  /** Whether the user can select rows, and how many; `undefined` when not. */
  readonly mode: Signal<WjGridRowSelection | undefined>;
  /** Whether a click on a cell selects its row. */
  readonly selectOnClick: Signal<boolean>;
  /** Whether the rows are drawn; an error takes their place, and the active row stays behind. */
  readonly hasRows: Signal<boolean>;
  /** Whether a shown column, by its place, is one of checkboxes. */
  isSelector(column: number): boolean;
  readonly counts: Signal<RowCounts>;
  /** The keys of the rows of the page, in display order. */
  readonly keys: Signal<readonly unknown[]>;
  /** The keys of the rows that pass the filters, on every page. */
  readonly viewKeys: Signal<readonly unknown[]>;
  /** The keys of what "all rows" are: the view's, or every row there is (#285, D10). */
  readonly selectableKeys: Signal<readonly unknown[]>;
  /** What the row with this key selects instead of itself; `null` when it does not. */
  groupOf(key: unknown): SelectableGroup | null;
  /** The tree whose rows select those under them; `null` without one (#286, D9). */
  readonly tree: Signal<SelectableTree | null>;
  /**
   * Whether a row shown is never selected itself: that of a group, its footer, or a row of a tree
   * that is there only for the ones under it (#286, D3).
   */
  selectsNothing(key: unknown): boolean;
  /** The keys of every row, whatever the filters; `null` when a server has the others (#283). */
  readonly allKeys: Signal<ReadonlySet<unknown> | null>;
}
