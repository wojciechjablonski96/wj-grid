import type { CellEditingPort } from '../../core/contracts/cell-editing-port';
import type { FormulaEditor } from '../../core/contracts/formula-editor';
import type { FormulaPlace } from '../../core/logic/formula-writing';
import { isInWidget } from '../../core/logic/grid-widgets';
import { type CellIdentity, type CellPlaces, isCellOfColumn } from './cell-places';

/** The cell where a formula is written. */
export interface OpenFormula extends CellIdentity {
  readonly editor: FormulaEditor;
}

/** A press on a cell while a formula is written: it writes the reference of the cell (#887, D20). */
export class CellPointing<T> {
  constructor(
    private readonly port: Pick<
      CellEditingPort<T>,
      'columnModel' | 'ownFocusTarget' | 'rowShownAt'
    >,
    private readonly places: CellPlaces<T>,
    private readonly opened: () => OpenFormula | null,
  ) {}

  /** Whether a press is for the formula, so nothing else may start with it. */
  takes(event: MouseEvent): boolean {
    const place = this.placeOf(event);
    return place !== null && this.opened()!.editor.takes(place);
  }

  /** Writes the reference; `false` for a press that is not for the formula. */
  onMouseDown(event: MouseEvent): boolean {
    if (!this.takes(event)) {
      return false;
    }
    // The field keeps the focus.
    event.preventDefault();
    this.opened()!.editor.point(this.placeOf(event)!);
    return true;
  }

  /** The cell under a press; `null` without a formula that is written, or for one that is not its business. */
  private placeOf({ button, target }: MouseEvent): FormulaPlace | null {
    const opened = this.opened();
    const cell = opened && this.port.ownFocusTarget(target);
    if (!cell || button !== 0) {
      return null;
    }
    // What is in a cell, such as the button that opens a row, keeps its press.
    const isTaken = this.places.isElementOf(opened, cell) || isInWidget(target as Element, cell);
    return isTaken ? null : this.formulaPlace(cell);
  }

  private formulaPlace(cell: HTMLElement): FormulaPlace | null {
    if (!isCellOfColumn(cell)) {
      return null;
    }
    const column = this.port.columnModel.resolved()[Number(cell.dataset['col'])];
    const row = this.port.rowShownAt(Number(cell.dataset['row']));
    return column && row !== null ? { row, columnId: column.id } : null;
  }
}
