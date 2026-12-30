import type { Signal } from '@angular/core';
import type { ColumnReads } from '../../core/contracts/column-commands';
import type { FocusCommands } from '../../core/contracts/focus-commands';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import type { CellPlace } from '../../core/logic/cell-range';
import { isControlColumn } from '../../core/logic/control-columns';
import { hasAnyModifier } from '../../core/logic/key-modifiers';
import { type RowCounts, placeOf } from '../../core/logic/row-sections';
import type { CellSelection } from './cell-selection';

/** What {@link RowMarks} reads, and the range it marks. */
export interface RowMarksPort<T> {
  readonly columnModel: Pick<ColumnReads<T>, 'resolved'>;
  readonly counts: Signal<RowCounts>;
  readonly focus: Pick<FocusCommands, 'reclaim'>;
  /** Cells can be marked: `cellSelection` is on, in a table. */
  readonly isOn: Signal<boolean>;
  readonly selection: Pick<CellSelection<T>, 'clear' | 'mark' | 'pressedRow' | 'rect' | 'startRow'>;
}

/**
 * Marks whole rows from the column of their numbers (#883, D7). A range holds only while its end is
 * the active cell, so it ends on the first data cell of a row, and focus goes there.
 */
export class RowMarks<T> implements KeyHandler {
  constructor(private readonly port: RowMarksPort<T>) {}

  /** Enter does as a press. */
  onKey(event: KeyboardEvent, cell: HTMLElement): KeyOutcome {
    const row = event.key === 'Enter' && !hasAnyModifier(event) ? this.rowOfNumber(cell) : null;
    if (row === null) {
      return 'pass';
    }
    event.preventDefault();
    this.mark(row, row);
    return 'stop';
  }

  /** The browser would give focus to the number: it belongs on the first data cell, once drawn. */
  onMouseDown(event: MouseEvent, cell: HTMLElement | null): void {
    const row = cell && this.rowOfNumber(cell);
    if (row === null) {
      return;
    }
    if (event.button !== 0 && event.button !== 2) {
      // The browser scrolls or goes back with it.
      this.port.selection.clear();
      return;
    }
    event.preventDefault();
    // Read before the grid takes focus: without it the user saw no active cell to start from.
    const start = this.port.selection.startRow() ?? row;
    this.port.focus.reclaim();
    if (event.button === 0 && event.shiftKey) {
      this.mark(start, row);
    } else if (!this.isForMenu(event) || !this.isMarked(row)) {
      this.mark(row, row);
    }
  }

  /** The cell that a menu opened on `place` is about: on a number the first of its row, marked. */
  cellForMenu(place: CellPlace): CellPlace {
    if (!this.isNumber(place.column)) {
      return place;
    }
    if (!this.isMarked(place.row)) {
      this.mark(place.row, place.row);
    }
    return { row: place.row, column: this.dataColumns().first };
  }

  /** Whether a column has the numbers of rows that can be marked. */
  isNumber(column: number): boolean {
    const isShown = this.columns()[column]?.source.rowNumber === true;
    return this.port.isOn() && isShown && this.dataColumns().first >= 0;
  }

  /** Whether the last press could mark the rows up to `row`: it was on another one. */
  canMarkFromPress(row: number): boolean {
    const start = this.port.selection.pressedRow();
    return start !== null && start !== row;
  }

  markFromPress(row: number): void {
    const start = this.port.selection.pressedRow();
    if (start !== null) {
      this.mark(start, row);
    }
  }

  private mark(from: number, to: number): void {
    const { first, last } = this.dataColumns();
    this.port.selection.mark({ row: from, column: last }, { row: to, column: first }, null);
  }

  /** Every data cell of the row is in the range. */
  private isMarked(row: number): boolean {
    const rect = this.port.selection.rect();
    const { first, last } = this.dataColumns();
    return (
      rect !== null &&
      row >= rect.firstRow &&
      row <= rect.lastRow &&
      rect.firstColumn <= first &&
      rect.lastColumn >= last
    );
  }

  /** The press of a Mac for the menu has Ctrl. */
  private isForMenu(event: MouseEvent): boolean {
    return event.button === 2 || event.ctrlKey;
  }

  /** The row of the page whose number a cell is for; `null` for any other cell. */
  private rowOfNumber(cell: HTMLElement): number | null {
    const place = placeOf(Number(cell.dataset['row']), this.port.counts());
    const isNumber = place.section === 'data' && this.isNumber(Number(cell.dataset['col']));
    return isNumber ? place.index : null;
  }

  private dataColumns(): { readonly first: number; readonly last: number } {
    const isData = this.columns().map((column) => !isControlColumn(column.source));
    return { first: isData.indexOf(true), last: isData.lastIndexOf(true) };
  }

  private columns(): ReturnType<ColumnReads<T>['resolved']> {
    return this.port.columnModel.resolved();
  }
}
