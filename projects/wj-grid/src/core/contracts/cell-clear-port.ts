import type { Signal } from '@angular/core';
import type { DataItem } from '../logic/group-rows';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { CellRect } from '../logic/cell-range';
import type { WjGridCellsChange } from '../model/wj-grid-cells-change';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { ColumnReads } from './column-commands';

/** What `CellClear` reads of the grid and calls on other owners (ADR-0007). */
export interface CellClearPort<T> {
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announce'>;
  readonly columnModel: Pick<ColumnReads<T>, 'resolved'>;
  /** The marked rectangle, else the active cell; `null` when that is no data cell. */
  readonly selection: { readonly source: Signal<CellRect | null> };
  /** Cells can be marked: `cellSelection` is on, in a table. */
  readonly isOn: Signal<boolean>;
  /** The rows of the page, in display order. */
  readonly items: Signal<readonly DataItem<T>[]>;
  /**
   * Not for a row of a tree that is there only for the ones under it (#286, D3), nor for a cell
   * under another one (#288, D8).
   */
  mayWrite(row: T, columnId: string): boolean;
  /** Tells the app what to change. */
  emit(change: WjGridCellsChange<T>): void;
}
