import type { WjGridCellChange } from '../model/wj-grid-cells-change';
import { isCarriedBy, typedKindOf } from './cell-editor';
import { isEditableAt, isSameValue } from './cell-fill';
import { refusalOf } from './cell-validation';
import type { WjGridResolvedColumn } from './resolve-column';

export interface ClearResult<T> {
  readonly changes: readonly WjGridCellChange<T>[];
  /** How many cells `validate` or `parse` would not have empty. */
  readonly refused: number;
}

/** What emptying the cells of some rows changes (#281, D3). */
export function clearChanges<T>(
  rows: readonly T[],
  columns: readonly WjGridResolvedColumn<T>[],
  mayWrite: (row: T, columnId: string) => boolean = () => true,
): ClearResult<T> {
  const outcomes = rows.flatMap((row) =>
    columns.filter(({ id }) => mayWrite(row, id)).map((column) => clearCell(column, row)),
  );
  return {
    changes: outcomes.filter((outcome) => typeof outcome === 'object'),
    refused: outcomes.filter((outcome) => outcome === 'refused').length,
  };
}

/** Whether Delete has a value to give the cells of the column. */
export function canBeCleared<T>({ source }: WjGridResolvedColumn<T>): boolean {
  const kind = typedKindOf(source);
  return source.parse !== undefined || (kind !== null && kind !== 'boolean');
}

/** The change of a cell; `kept` when it is not Delete's to empty, or empty already. */
function clearCell<T>(
  column: WjGridResolvedColumn<T>,
  row: T,
): WjGridCellChange<T> | 'kept' | 'refused' {
  const { source } = column;
  const previous = column.value(row);
  if (isBlank(previous) || !canBeCleared(column) || !isEditableAt(source, row)) {
    return 'kept';
  }
  const kind = typedKindOf(source);
  // Texts of several lines are emptied too, whatever the control.
  const holds = kind === 'text' ? 'large-text' : kind;
  if (!source.parse && holds !== null && !isCarriedBy(holds, previous)) {
    return 'kept';
  }
  const value = source.parse ? source.parse('', row) : holds === 'large-text' ? '' : null;
  if (isSameValue(value, previous)) {
    return 'kept';
  }
  const isRefused = value === undefined || refusalOf(column, value, row) !== null;
  return isRefused ? 'refused' : { row, columnId: column.id, value, previous };
}

function isBlank(value: unknown): boolean {
  return value === null || value === undefined || value === '';
}
