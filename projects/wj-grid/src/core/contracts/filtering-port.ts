import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../i18n/wj-grid-intl';
import type { DistinctValue } from '../logic/distinct-values';
import type { ReturnFocusPort } from '../logic/return-focus';
import type { WjGridColumn } from '../model/wj-grid-column';
import type { WjGridColumnFilter } from '../model/wj-grid-filter';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { GestureCommands } from './gesture-commands';
import type { MenuStatus } from './menu-status';
import type { TooltipCommands } from './tooltip-commands';

/** What `GridFiltering` reads of the grid (ADR-0007); the `filters` model is a separate argument. */
export interface FilteringPort<T> {
  readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
  readonly announcer: Pick<GridAnnouncer, 'announceLater'>;
  readonly columns: Signal<readonly WjGridColumn<T>[]>;
  /** The filters that take effect, by column id, hidden columns included. */
  readonly effectiveFilters: Signal<ReadonlyMap<string, WjGridColumnFilter>>;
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
  /** The values of a column in all the rows; it reads every row. */
  distinctValues(columnId: string): readonly DistinctValue[];
}
