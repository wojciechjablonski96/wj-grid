import type { Signal } from '@angular/core';
import type { DataItem } from '../logic/group-rows';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { RowCounts } from '../logic/row-sections';
import type { WjGridResolvedColumn } from '../angular/wj-grid-resolved-column';
import type { WjGridCellsChange } from '../model/wj-grid-cells-change';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { ColumnReads } from './column-commands';
import type { FocusCommands } from './focus-commands';

/** What `CellHistory` reads of the grid and calls on other owners (ADR-0007). */
export interface CellHistoryPort<T> {
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announce'>;
  readonly focus: Pick<FocusCommands, 'activate'>;
  readonly columnModel: Pick<ColumnReads<T>, 'resolved'>;
  /** The `undo` input. */
  readonly isOn: Signal<boolean>;
  /** The keys work: in a table, not in cards. */
  readonly hasKeys: Signal<boolean>;
  /** Every column and row, those not shown now too. */
  readonly columns: Signal<readonly WjGridResolvedColumn<T>[]>;
  readonly rows: Signal<readonly T[]>;
  readonly counts: Signal<RowCounts>;
  /** The rows of the page, in display order. */
  readonly items: Signal<readonly DataItem<T>[]>;
  rowKey(row: T): unknown;
  /** Tells the app what to change. */
  emit(change: WjGridCellsChange<T>): void;
}
