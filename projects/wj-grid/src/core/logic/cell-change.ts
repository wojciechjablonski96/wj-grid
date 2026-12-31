import type { WjGridCellChange } from '../model/wj-grid-cells-change';
import { hasFormulas, isFormula } from './formula-text';
import type { ResolvedColumn } from './resolve-column';

/**
 * The change of a cell to `value`. All that writes makes it here: `previous` is what the row holds,
 * which of a formula is its text and never the result (#887, D23).
 */
export function cellChange<T>(
  column: Pick<ResolvedColumn<T>, 'id' | 'stored'>,
  row: T,
  value: unknown,
): WjGridCellChange<T> {
  return { row, columnId: column.id, value, previous: column.stored(row) };
}

/** Whether the cell has a formula, right or wrong. */
export function hasFormulaAt<T>(
  { source, stored }: Pick<ResolvedColumn<T>, 'source' | 'stored'>,
  row: T,
): boolean {
  return hasFormulas(source) && isFormula(stored(row));
}
