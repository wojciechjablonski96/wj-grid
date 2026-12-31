import type { WjGridCellChange } from '../model/wj-grid-cells-change';
import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { blockOutcomes } from './cell-block';
import { hasFormulaAt } from './cell-change';
import { type FormulaBlocks, type FormulaContent, NO_FORMULAS } from './formula-writing';
import type { ResolvedColumn } from './resolve-column';

/** Whether some cell of the column may be changed; a function is asked only per row. */
export function mayBeEditable<T>(column: WjGridColumnBase<T>): boolean {
  const hasValue = column.field !== undefined || column.value !== undefined;
  return hasValue && column.editable !== undefined && column.editable !== false;
}

/** Whether the user may change the cell of `row` (#276, D8). */
export function isEditableAt<T>(column: WjGridColumnBase<T>, row: T): boolean {
  if (!mayBeEditable(column)) {
    return false;
  }
  return typeof column.editable === 'function' ? column.editable(row) : true;
}

export interface FillResult<T> {
  readonly changes: readonly WjGridCellChange<T>[];
  /** How many cells the app refused with `validate` (#280), or a formula could not go to (#887). */
  readonly refused: number;
}

/** What a fill passes by; the default is nothing. */
export interface FillLimits<T> {
  /** Whether a cell has a value to repeat. */
  mayRead(row: T, columnId: string): boolean;
  mayWrite(row: T, columnId: string): boolean;
}

const NO_LIMITS: FillLimits<unknown> = { mayRead: () => true, mayWrite: () => true };

/**
 * What the targets get when the source rows are repeated over them (#276, D10): target `i` the values
 * of source row `i mod n`. Cells outside the limits, not editable, or with the value already, are
 * left out. A formula is repeated with its references moved (#887, D7).
 */
export function fillChanges<T>(
  sources: readonly T[],
  targets: readonly T[],
  columns: readonly ResolvedColumn<T>[],
  limits: FillLimits<T> = NO_LIMITS,
  formulas: FormulaBlocks = NO_FORMULAS,
): FillResult<T> {
  const cells = targets.flatMap((row, index) => {
    const source = sources[index % sources.length];
    return columns
      .filter(({ id }) => limits.mayRead(source, id) && limits.mayWrite(row, id))
      .filter((column) => isEditableAt(column.source, row))
      .map((column) => ({ row, column, content: contentOf(column, source, formulas) }));
  });
  const outcomes = blockOutcomes(cells, formulas);
  return {
    changes: outcomes.filter((outcome) => typeof outcome === 'object'),
    refused: outcomes.filter((outcome) => outcome === 'refused').length,
  };
}

function contentOf<T>(column: ResolvedColumn<T>, row: T, formulas: FormulaBlocks): FormulaContent {
  return hasFormulaAt(column, row)
    ? formulas.lift({ row, columnId: column.id })
    : { value: column.value(row) };
}
