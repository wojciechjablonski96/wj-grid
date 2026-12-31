import type { ColumnSpan } from '../logic/column-spans';
import type { ElementRef, Signal } from '@angular/core';
import type { CellPlace, CellRect } from '../logic/cell-range';
import type { RowCounts } from '../logic/row-sections';
import type { WjGridCellMenu } from '../model/wj-grid-menu';
import type { WjGridCellRange } from '../model/wj-grid-cell-range';
import type { CellMenuCommands } from './cell-menu-commands';
import type { ColumnReads } from './column-commands';
import type { FocusCommands } from './focus-commands';
import type { TooltipCommands } from './tooltip-commands';

/** What `CellMenuState` reads of the grid and calls on other owners (ADR-0007). */
export interface CellMenuPort<T> {
  readonly host: HTMLElement;
  /** The app's items, or whether there is a menu at all. */
  readonly cellMenu: Signal<WjGridCellMenu<T> | boolean>;
  readonly isTable: Signal<boolean>;
  /** The open menu's popover, once rendered. */
  readonly menuElement: Signal<ElementRef | undefined>;
  readonly columnModel: Pick<ColumnReads<T>, 'resolved'>;
  readonly cellTooltip: Pick<TooltipCommands, 'hideTooltip'>;
  readonly focus: Pick<FocusCommands, 'active' | 'activate' | 'focusTarget' | 'reclaim'>;
  readonly selection: {
    readonly range: Signal<WjGridCellRange<T> | null>;
    /** The marked rectangle; `null` for one cell. */
    readonly rect: Signal<CellRect | null>;
  };
  /** Whole rows, marked from the column of their numbers (#883, D8). */
  readonly rowMarks: {
    isNumber(column: number): boolean;
    /** The cell a menu opened on `place` is about; the row of a number is marked first. */
    cellForMenu(place: CellPlace): CellPlace;
  };
  /** The grid's own items, in menu order. */
  readonly commands: readonly CellMenuCommands[];
  /** Those among them that are about the row, the only ones of a card or a handle (#289, D7). */
  readonly rowCommands: CellMenuCommands;
  /** Those about the note of the cell, which are there without `cellMenu` too (#892, D7). */
  readonly noteCommands: CellMenuCommands;
  /** Whether a shown column has the handles of the rows. */
  isHandle(column: number): boolean;
  readonly counts: Signal<RowCounts>;
  /** The app's row at a place of the page; `null` for a group row, or for none. */
  rowAt(index: number): T | null;
  /** The keys of the rows of the page, in display order. */
  readonly keys: Signal<readonly unknown[]>;
  cellAt(row: number, column: number): HTMLElement | null;
  /** The columns the cell at a place stands for; `row` is the logical row (#288). */
  spanAt(row: number, column: number): ColumnSpan;
}
