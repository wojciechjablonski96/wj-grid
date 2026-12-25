import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../i18n/wj-grid-intl';
import type { RowCounts } from '../logic/row-sections';
import type { WjGridRowSelection } from '../model/wj-grid-row-selection';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { FocusCommands } from './focus-commands';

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
  /** The keys of every row, whatever the filters; `null` when a server has the others (#283). */
  readonly allKeys: Signal<ReadonlySet<unknown> | null>;
}
