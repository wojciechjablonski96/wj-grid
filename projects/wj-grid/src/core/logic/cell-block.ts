import type { WjGridCellChange } from '../model/wj-grid-cells-change';
import { cellChange } from './cell-change';
import { refusalOf } from './cell-validation';
import type { FormulaBlocks, FormulaContent } from './formula-writing';
import type { ResolvedColumn } from './resolve-column';
import { isSameValue } from './same-value';

/** What a fill or a paste puts in a cell. */
export interface BlockCell<T> {
  readonly row: T;
  readonly column: ResolvedColumn<T>;
  readonly content: FormulaContent;
}

/** The change of a cell; `same` when it has that already. */
export type CellOutcome<T> = WjGridCellChange<T> | 'same' | 'refused';

/**
 * What comes of each cell of a block. The results of its formulas are those with the whole block in
 * place, so they are read together (#887, D16).
 */
export function blockOutcomes<T>(
  cells: readonly BlockCell<T>[],
  formulas: FormulaBlocks,
): readonly CellOutcome<T>[] {
  const hasFormula = cells.some(({ content }) => !('value' in content));
  const readings = hasFormula
    ? formulas.readBlock(
        cells.map(({ row, column, content }) => ({ row, columnId: column.id, content })),
      )
    : [];
  return cells.map(({ row, column, content }, index) => {
    if ('value' in content) {
      return outcomeOf(column, row, content.value, content.value);
    }
    const { stored, result } = readings[index];
    return stored === null ? 'refused' : outcomeOf(column, row, stored, result);
  });
}

/** `judged` is what the app is asked about: the result of a formula, which it is not if blank. */
function outcomeOf<T>(
  column: ResolvedColumn<T>,
  row: T,
  written: unknown,
  judged: unknown,
): CellOutcome<T> {
  if (isSameValue(written, column.stored(row))) {
    return 'same';
  }
  const isBlankResult = judged === null && written !== null;
  const isRefused = !isBlankResult && refusalOf(column, judged, row) !== null;
  return isRefused ? 'refused' : cellChange(column, row, written);
}
