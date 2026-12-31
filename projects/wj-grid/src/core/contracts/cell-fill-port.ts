import type { Signal } from '@angular/core';
import type { DataItem } from '../logic/group-rows';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { CellPlace, CellRect } from '../logic/cell-range';
import type { RowCounts } from '../logic/row-sections';
import type { FormulaBlocks } from '../logic/formula-writing';
import type { WjGridCellsChange } from '../model/wj-grid-cells-change';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { CellPage } from './cell-selection-port';
import type { ColumnReads } from './column-commands';
import type { FocusCommands } from './focus-commands';
import type { CellDragPort } from './range-drag-port';

/** What `CellFill` reads of the grid and calls on other owners (ADR-0007). */
export interface CellFillPort<T> extends CellDragPort {
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announce'>;
  readonly focus: Pick<FocusCommands, 'focusTarget' | 'holds'>;
  readonly columnModel: Pick<ColumnReads<T>, 'resolved'>;
  readonly selection: {
    /** Another object once a place may mean another cell. */
    readonly page: Signal<CellPage>;
    /** The marked rectangle, else the active cell; `null` when that is no data cell. */
    readonly source: Signal<CellRect | null>;
    /** The place of the cell that is drawn at a place: its own column (#288). */
    drawnPlace(place: CellPlace): CellPlace;
    /** Marks a range without a text. */
    select(anchor: CellPlace, end: CellPlace): void;
  };
  /** Cells can be marked: `cellSelection` is on, in a table. */
  readonly isOn: Signal<boolean>;
  /** The last pointer was a finger or a pen, whose drag scrolls: there is no handle. */
  readonly dragScrolls: Signal<boolean>;
  readonly counts: Signal<RowCounts>;
  /** The rows of the page, in display order. */
  readonly items: Signal<readonly DataItem<T>[]>;
  /** Those of some displayed rows that are rows of the app with cells (#285, #288). */
  rowsWithCells(items: readonly DataItem<T>[]): readonly T[];
  /**
   * Not for a row of a tree that is there only for the ones under it (#286, D3), nor for a cell
   * under another one (#288, D8).
   */
  mayWrite(row: T, columnId: string): boolean;
  /** Whether a cell is under another one, which shows nothing of it (#288). */
  isCovered(row: T, columnId: string): boolean;
  /** Moves formulas and reads those of a text (#887). */
  readonly formulas: FormulaBlocks;
  /** Tells the app what to change. */
  emit(change: WjGridCellsChange<T>): void;
}
