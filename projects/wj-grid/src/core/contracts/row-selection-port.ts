import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../i18n/wj-grid-intl';
import type { RowCounts } from '../logic/row-sections';
import type { WjGridRowSelection } from '../model/wj-grid-row-selection';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { FocusCommands } from './focus-commands';

/** A group row, as the selection sees it. */
export interface SelectableGroup {
  /** The keys of its rows that pass the filters; made at each call. */
  keys(): readonly unknown[];
  readonly isOpen: boolean;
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
  /** Whether group rows select their rows (#285). */
  readonly selectsGroups: Signal<boolean>;
  /** The keys of the rows of the group with this key; `null` when it is no group's. */
  groupOf(key: unknown): SelectableGroup | null;
  /**
   * Whether a row shown can not be selected: the footer of a group, or a row of a tree that is there
   * only for the ones under it (#286, D3).
   */
  selectsNothing(key: unknown): boolean;
  /** The keys of every row, whatever the filters; `null` when a server has the others (#283). */
  readonly allKeys: Signal<ReadonlySet<unknown> | null>;
}
