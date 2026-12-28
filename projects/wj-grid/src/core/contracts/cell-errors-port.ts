import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { WjGridResolvedColumn } from '../angular/wj-grid-resolved-column';
import type { GridAnnouncer } from '../services/grid-announcer';

/** What `CellErrors` reads of the grid (ADR-0007). */
export interface CellErrorsPort<T> {
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announceAfterPending'>;
  /** Every column and row, those not shown now too: an error may come after a sort or a filter. */
  readonly columns: Signal<readonly WjGridResolvedColumn<T>[]>;
  readonly rows: Signal<readonly T[]>;
  rowKey(row: T): unknown;
  /** Whether a cell is under another one, which shows nothing of it (#288). */
  isCovered(row: T, columnId: string): boolean;
}
