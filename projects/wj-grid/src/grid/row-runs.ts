import { isControlColumn } from '../core/logic/control-columns';
import { type Signal, computed } from '@angular/core';
import { type DataItem, isAppRow } from '../core/logic/group-rows';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import { type ViewStart, joinsRows, viewStartAt } from '../core/logic/row-runs';
import type { ColumnSpans } from './column-spans';
import type { RowDetails } from './row-details';
import type { RowLayout } from './row-layout';

/** What {@link RowRuns} reads. */
export interface RowRunsInputs<T> {
  /** The rows of the page, in displayed order. */
  readonly items: Signal<readonly DataItem<T>[]>;
  readonly details: Pick<RowDetails<T>, 'isOpenAt'>;
  readonly rows: Pick<RowLayout<T>, 'indexAt' | 'offsetOf'>;
  /** Whether the cells of a column stand for the same columns in two rows. */
  readonly spans: Pick<ColumnSpans<T>, 'isSameIn'>;
  /** Where the view of the rows starts, under what is stuck, in rem; `null` when all are drawn. */
  readonly viewTop: Signal<number | null>;
}

/** How a cell of a run is drawn. */
export interface RunCell {
  /** The value is shown in another row of the run. */
  readonly isRepeated: boolean;
  /** The next row goes on with the run: there is no line between them. */
  readonly goesOn: boolean;
}

/**
 * The runs of rows that repeat a value (#288, D1, D2). Each row keeps its cell: a run is only how
 * the drawn cells look, so it is asked cell by cell and nothing is kept.
 */
export class RowRuns<T> {
  private readonly viewStart = computed<ViewStart | null>(
    () => {
      const top = this.inputs.viewTop();
      return top === null ? null : viewStartAt(top, this.inputs.rows);
    },
    { equal: (a, b) => a?.cut === b?.cut && a?.whole === b?.whole },
  );

  constructor(private readonly inputs: RowRunsInputs<T>) {}

  /** How the cell of a data row is drawn; `null` when it is in no run. */
  cellAt(column: WjGridResolvedColumn<T>, index: number): RunCell | null {
    if (!column.source.spanRows || isControlColumn(column.source)) {
      return null;
    }
    const isJoined = this.joinsAbove(column, index);
    const goesOn = this.joinsAbove(column, index + 1);
    if (!isJoined && !goesOn) {
      return null;
    }
    return { isRepeated: !this.showsValue(index, isJoined, goesOn), goesOn };
  }

  private joinsAbove(column: WjGridResolvedColumn<T>, index: number): boolean {
    const items = this.inputs.items();
    const row = items[index];
    const above = items[index - 1];
    // An open detail is between the two rows.
    const areNeighbours = row !== undefined && above !== undefined;
    if (!areNeighbours || !isAppRow(row) || !isAppRow(above)) {
      return false;
    }
    const isJoined = !this.inputs.details.isOpenAt(index - 1) && joinsRows(column, row, above);
    return isJoined && this.inputs.spans.isSameIn(row, above, column.id);
  }

  /** The first row of the run shows it, or the first one wholly in view, or else the last one. */
  private showsValue(index: number, isJoined: boolean, goesOn: boolean): boolean {
    const start = this.viewStart();
    if (index === start?.whole) {
      return true;
    }
    return index === start?.cut ? !goesOn : !isJoined;
  }
}
