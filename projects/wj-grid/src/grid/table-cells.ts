import type { Signal } from '@angular/core';
import { spansIn } from '../core/logic/column-spans';
import { isControlColumn } from '../core/logic/control-columns';
import type { GroupItem } from '../core/logic/group-rows';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import { tableCell } from '../core/logic/table-cell';
import type { WjGridTableCell } from '../core/model/wj-grid-table';
import type { ColumnModel } from './column-model';
import type { GridColumns } from './grid-columns';
import type { RowModel } from './row-model';

/** What {@link TableCells} reads. */
export interface TableCellsInputs<T> {
  readonly columnModel: Pick<ColumnModel<T>, 'cardColumns'>;
  /** Rows of the app are under its columns, which are not those shown in a pivot (#888). */
  readonly appColumns: Pick<GridColumns<T>, 'sides'>;
  readonly rowModel: Pick<RowModel<T>, 'rowGroups'>;
  /** Whether the first column on the screen has labels or toggles, so none of its cells covers others (#288). */
  readonly hasLabels: Signal<boolean>;
  /** The note of a cell of a data row, if any (#892). */
  readonly noteOf: (column: WjGridResolvedColumn<T>, row: T) => string | null;
  readonly labelOf: (item: GroupItem<T>) => string;
}

/** The cells of rows, for the columns of one table. */
export class TableCells<T> {
  /** The places of the columns whose cells may cover others. */
  private readonly spanning: readonly number[];
  /** The same for data rows: the cell with the label or the toggle covers none, as on the screen. */
  private readonly spanningInData: readonly number[];

  constructor(
    private readonly columns: readonly WjGridResolvedColumn<T>[],
    private readonly inputs: TableCellsInputs<T>,
  ) {
    this.spanning = columns.flatMap(({ source }, place) =>
      source.spanColumns && !isControlColumn(source) ? [place] : [],
    );
    const label = inputs.hasLabels() ? inputs.columnModel.cardColumns()[0]?.id : undefined;
    this.spanningInData = this.spanning.filter((place) => columns[place].id !== label);
  }

  of(row: T): readonly WjGridTableCell[] {
    return this.cellsOf(row, this.spanningInData, this.inputs.noteOf);
  }

  ofPinned(row: T): readonly WjGridTableCell[] {
    return this.cellsOf(row, this.spanning);
  }

  /** Of a group, its footer or the last row of a pivot: the label in the first column, and the totals (D4). */
  ofGroup(item: GroupItem<T>): readonly WjGridTableCell[] {
    const { labelOf, rowModel } = this.inputs;
    return this.columns.map((column, place) => {
      const total = rowModel.rowGroups.totalCell(item, column);
      return place === 0 ? { text: [labelOf(item), total.text].filter(Boolean).join(' ') } : total;
    });
  }

  private cellsOf(
    row: T,
    spanning: readonly number[],
    noteOf?: TableCellsInputs<T>['noteOf'],
  ): readonly WjGridTableCell[] {
    const cells = this.columns.map((column) => {
      const cell = cellOf(row, column);
      const note = noteOf?.(column, row);
      return note ? { ...cell, note } : cell;
    });
    if (spanning.length === 0) {
      return cells;
    }
    const sides = this.inputs.appColumns.sides();
    const sideOf = (place: number): 'start' | 'end' | undefined => {
      const side = sides.get(this.columns[place].id);
      return side === 'none' ? undefined : side;
    };
    for (const { first, last } of spansIn(row, this.columns, { spanning, sideOf })) {
      // What is under another cell is not shown.
      cells.fill({ text: '' }, first + 1, last + 1);
    }
    return cells;
  }
}

function cellOf<T>(row: T, { source, text, value }: WjGridResolvedColumn<T>): WjGridTableCell {
  return tableCell(text(row), {
    value: value(row),
    type: source.type,
    isFormatted: source.format !== undefined,
  });
}
