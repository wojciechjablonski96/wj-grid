import type { Signal } from '@angular/core';
import type { RowCounts } from '../logic/row-sections';
import type { ColumnReads } from './column-commands';

/** What `PointerCells` reads of the grid (ADR-0007). */
export interface PointerCellsPort<T> {
  readonly host: HTMLElement;
  readonly rootFontSize: Signal<number>;
  readonly counts: Signal<RowCounts>;
  readonly columnModel: Pick<ColumnReads<T>, 'resolved' | 'solvedWidths' | 'pinLayout'>;
  /** The heights of what stays above and below the data rows, group rows with them, in rem. */
  readonly topBlockHeight: Signal<number>;
  readonly bottomBlockHeight: Signal<number>;
  isRtl(): boolean;
  /** The viewport y of the start of the data rows, as scrolled now; `null` without rows. */
  dataTop(): number | null;
  /** The data row at a height in rem below that start. */
  rowAt(top: number): number;
  /** Where a data row starts, in rem below the first one. */
  offsetOf(row: number): number;
}
