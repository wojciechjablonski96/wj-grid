import type { WjGridCellChange } from '../model/wj-grid-cells-change';
import { isBlank } from './blank';
import { cellChange, hasFormulaAt } from './cell-change';
import { isCarriedBy, typedKindOf } from './cell-editor';
import { isEditableAt } from './cell-fill';
import { isSameValue } from './same-value';
import { refusalOf } from './cell-validation';
import type { ResolvedColumn } from './resolve-column';

export interface ClearResult<T> {
  readonly changes: readonly WjGridCellChange<T>[];
  /** How many cells `validate` or `parse` would not have empty. */
  readonly refused: number;
}

/** What emptying the cells of some rows changes (#281, D3). */
export function clearChanges<T>(
  rows: readonly T[],
  columns: readonly ResolvedColumn<T>[],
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

/** Whether Delete has a value to give the cells of the column in these rows, or a formula to take. */
export function canBeCleared<T>(column: ResolvedColumn<T>, rows: readonly T[]): boolean {
  return hasEmptyValue(column) || rows.some((row) => hasFormulaAt(column, row));
}

/** The change of a cell; `kept` when it is not Delete's to empty, or empty already. */
function clearCell<T>(column: ResolvedColumn<T>, row: T): WjGridCellChange<T> | 'kept' | 'refused' {
  const isOurs = hasFormulaAt(column, row) || hasOwnValue(column, row);
  if (!isOurs || !isEditableAt(column.source, row)) {
    return 'kept';
  }
  const value = emptyValue(column, row);
  if (isSameValue(value, column.stored(row))) {
    return 'kept';
  }
  const isRefused = value === undefined || refusalOf(column, value, row) !== null;
  return isRefused ? 'refused' : cellChange(column, row, value);
}

/** Whether the type of the column says what an empty cell has, or `parse` does. */
function hasEmptyValue<T>({ source }: ResolvedColumn<T>): boolean {
  const kind = typedKindOf(source);
  return source.parse !== undefined || (kind !== null && kind !== 'boolean');
}

/** Whether the cell has a value to empty: not one of another type than its column. */
function hasOwnValue<T>(column: ResolvedColumn<T>, row: T): boolean {
  const value = column.stored(row);
  if (isBlank(value) || !hasEmptyValue(column)) {
    return false;
  }
  const kind = typedKindOf(column.source);
  // Texts of several lines are emptied too, whatever the control.
  const holds = kind === 'text' ? 'largeText' : kind;
  return column.source.parse !== undefined || holds === null || isCarriedBy(holds, value);
}

/** What an empty cell of the column has: what `parse` says, or else its type. */
export function emptyValue<T>({ source }: Pick<ResolvedColumn<T>, 'source'>, row: T): unknown {
  if (source.parse) {
    return source.parse('', row);
  }
  const kind = typedKindOf(source);
  return kind === 'text' || kind === 'largeText' ? '' : null;
}
