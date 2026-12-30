import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { DistinctValue } from '../logic/distinct-values';
import type { ReturnFocusPort } from '../services/return-focus';
import type { WjGridColumn } from '../angular/wj-grid-column';
import type { WjGridColumnFilter } from '../model/wj-grid-filter';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { GestureCommands } from './gesture-commands';
import type { MenuStatus } from './menu-status';
import type { TooltipCommands } from './tooltip-commands';

/**
 * Where the filter dialog has the values of a column from: all the `rows`; the column's
 * `filterValues`, `given` as a server has the rows; or `nowhere`, so it offers none (#283, D10).
 */
export type FilterValuesFrom = 'rows' | 'given' | 'nowhere';

/** What `GridFiltering` reads of the grid (ADR-0007); the `filters` model is a separate argument. */
export interface FilteringPort<T> {
  readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
  readonly announcer: Pick<GridAnnouncer, 'announceLater'>;
  readonly columns: Signal<readonly WjGridColumn<T>[]>;
  /** The filters that take effect, by column id, hidden columns included. */
  readonly effectiveFilters: Signal<ReadonlyMap<string, WjGridColumnFilter>>;
  /** Whether the filter across columns takes effect, which is not a filter of a column (#787). */
  isCombinedFiltered(): boolean;
  /** The number of rows that pass the filters. */
  readonly rowCount: Signal<number>;
  /** The number of rows without the filters. */
  readonly totalCount: Signal<number>;
  /** Called after each write of `filters` by the user, as the sort's (`SortingPort`). */
  written(): void;
  /** Opens the filter dialog of a column, for its menu item; late-bound. */
  openDialog(columnId: string): void;
}

/** What `FilterDialogState` reads of the grid and calls on other owners. */
export interface FilterDialogPort<T> extends ReturnFocusPort<T> {
  readonly columns: Signal<readonly WjGridColumn<T>[]>;
  readonly effectiveFilters: Signal<ReadonlyMap<string, WjGridColumnFilter>>;
  readonly gestures: Pick<GestureCommands, 'endGesture'>;
  readonly cellTooltip: Pick<TooltipCommands, 'hideTooltip'>;
  readonly menuStatus: Pick<MenuStatus, 'close'>;
  /** Where the values of a column come from (#283). */
  filterValuesFrom(columnId: string): FilterValuesFrom;
  /** Whether a filter may have conditions and values: not for a server that reads one (#884). */
  readonly canAskBoth: Signal<boolean>;
  /** The values of a column, in all the rows or given; it may read every row. */
  distinctValues(columnId: string): readonly DistinctValue[];
}
