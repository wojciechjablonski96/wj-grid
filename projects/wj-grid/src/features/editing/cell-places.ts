import { type Signal, linkedSignal } from '@angular/core';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import type { CellEditingPort } from '../../core/contracts/cell-editing-port';
import { hasFormulaAt } from '../../core/logic/cell-change';
import { canEdit } from '../../core/logic/cell-editor';
import { isEditableAt } from '../../core/logic/cell-fill';
import { type CellPlace, isSamePlace } from '../../core/logic/cell-range';
import { hasFormulas } from '../../core/logic/formula-text';
import { placeOf, rowOf } from '../../core/logic/row-sections';

/** A cell by its row and its column, wherever they are by now. */
export interface CellIdentity {
  readonly rowKey: unknown;
  readonly columnId: string;
}

/** What the places of the cells are read from. */
export type CellPlacesPort<T> = Pick<
  CellEditingPort<T>,
  'columnModel' | 'counts' | 'focus' | 'formulas' | 'isOn' | 'keys' | 'rowAt' | 'spanAt'
>;

/** Whether an element is a cell of one column, not one over the whole row. */
export function isCellOfColumn({ dataset }: HTMLElement): boolean {
  return dataset['wjGridCell'] !== undefined && dataset['wjGridFullRow'] === undefined;
}

/** Where the cells that can be edited are (#279): `CellEditing` asks it, and it changes nothing. */
export class CellPlaces<T> {
  constructor(private readonly port: CellPlacesPort<T>) {}

  /** Whether a field opens for what the cell has: its own, or the one for formulas (#887, D15). */
  canEdit(column: WjGridResolvedColumn<T>, row: T): boolean {
    return hasFormulaAt(column, row) ? this.canWriteFormula(column, row) : canEdit(column, row);
  }

  /** Whether the cell may get a formula, whatever it has. */
  canWriteFormula({ source }: WjGridResolvedColumn<T>, row: T): boolean {
    return this.port.formulas.texts() !== null && hasFormulas(source) && isEditableAt(source, row);
  }

  canEditAt(place: CellPlace): boolean {
    return this.isCellThat(place, (column, row) => this.canEdit(column, row));
  }

  canWriteFormulaAt(place: CellPlace): boolean {
    return this.isCellThat(place, (column, row) => this.canWriteFormula(column, row));
  }

  /** Whether the column of a cell takes formulas, also where they are not calculated. */
  takesFormulasAt({ column }: CellPlace): boolean {
    const resolved = this.columnAt(column);
    return resolved !== undefined && hasFormulas(resolved.source);
  }

  /** Whether there is a cell of the app at a place, drawn there, of which `test` is true. */
  private isCellThat(
    { row, column }: CellPlace,
    test: (column: WjGridResolvedColumn<T>, row: T) => boolean,
  ): boolean {
    const resolved = this.columnAt(column);
    const item = this.port.rowAt(row);
    const isCell = this.port.isOn() && !!resolved && item !== null;
    return isCell && this.drawnColumn(row, column) === column && test(resolved, item);
  }

  private columnAt(column: number): WjGridResolvedColumn<T> | undefined {
    return this.port.columnModel.resolved()[column];
  }

  /** The own column of the cell that is drawn at a place (#288, D7). */
  private drawnColumn(row: number, column: number): number {
    return this.port.spanAt(rowOf('data', row, this.port.counts()), column).first;
  }

  /** Where a cell is now; `null` when it is gone or may not be edited any longer. */
  find({ rowKey, columnId }: CellIdentity): CellPlace | null {
    const place = {
      row: this.port.keys().indexOf(rowKey),
      column: this.port.columnModel.resolved().findIndex(({ id }) => id === columnId),
    };
    // The field for formulas opens also where the own one could not carry the value.
    return this.canEditAt(place) || this.canWriteFormulaAt(place) ? place : null;
  }

  /** The value a cell has now; the last one it had once it is gone. */
  valueSignalOf(cell: CellIdentity): Signal<unknown> {
    return linkedSignal<{ readonly value: unknown } | null, unknown>({
      source: () => {
        const place = this.find(cell);
        const column = place && this.columnAt(place.column);
        return column ? { value: column.value(this.port.rowAt(place.row)!) } : null;
      },
      computation: (now, before) => (now === null ? before?.value : now.value),
    }).asReadonly();
  }

  /** The cell that has the keys. */
  active(): CellPlace | null {
    const active = this.port.focus.active();
    if (active?.kind !== 'cell' || active.place.section !== 'data') {
      return null;
    }
    const { index } = active.place;
    return { row: index, column: this.drawnColumn(index, active.column) };
  }

  /** Where the element of a cell is; `null` for one that is not of a row of the app. */
  ofElement(element: HTMLElement): CellPlace | null {
    if (!isCellOfColumn(element)) {
      return null;
    }
    const { dataset } = element;
    const place = placeOf(Number(dataset['row']), this.port.counts());
    return place.section === 'data' ? { row: place.index, column: Number(dataset['col']) } : null;
  }

  isElementOf(cell: CellIdentity, element: HTMLElement): boolean {
    const place = this.ofElement(element);
    return (
      place !== null &&
      this.columnAt(place.column)?.id === cell.columnId &&
      this.port.keys()[place.row] === cell.rowKey
    );
  }

  /** The column that focus goes to at a place: focus that is on the cell keeps its own, maybe a covered one. */
  focusColumn(place: CellPlace): number {
    const active = this.port.focus.active();
    const activePlace = this.active();
    const isActive = active?.kind === 'cell' && activePlace && isSamePlace(activePlace, place);
    return isActive ? active.column : place.column;
  }
}
