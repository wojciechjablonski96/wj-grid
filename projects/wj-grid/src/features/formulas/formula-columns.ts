import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { WjGridFormulaTexts } from '../../core/i18n/formula-texts';
import { isBlank } from '../../core/logic/blank';
import { withFacts } from '../../core/logic/cell-facts';
import type { FormulaProblem } from '../../core/logic/formula-problem';
import { formulaProblemText } from '../../core/logic/formula-problem-text';
import { hasFormulas, isFormula } from '../../core/logic/formula-text';
import type { SheetResults } from './sheet-results';
import type { SourceColumn } from './sheet-source';

type Column = WjGridColumn<unknown>;

/** The columns, where one with formulas gives their results (#887, D23). */
export function formulaColumns(
  columns: readonly Column[],
  results: SheetResults,
  texts: () => WjGridFormulaTexts,
): readonly Column[] {
  if (!columns.some((column) => hasFormulas(column))) {
    return columns;
  }
  const sources = results.source().columns;
  return columns.map((column) => {
    const source = sources.get(column.id);
    return source?.hasFormulas ? withResults(column, source, results, texts) : column;
  });
}

function withResults(
  column: Column,
  { id, stored }: SourceColumn,
  results: SheetResults,
  texts: () => WjGridFormulaTexts,
): Column {
  const { format } = column;
  const problemIn = (row: unknown): FormulaProblem | null =>
    isFormula(stored(row)) ? (results.resultOf(row, id)?.problem ?? null) : null;
  const value = (row: unknown): unknown => {
    const held = stored(row);
    return isFormula(held) ? (results.resultOf(row, id)?.value ?? null) : held;
  };
  const cellError = (row: unknown): string | null => {
    const problem = problemIn(row);
    if (!problem) {
      return column.cellError?.(row) ?? null;
    }
    const read = { ...results.writing(), stored: stored(row) as string };
    return texts().cannotCalculate(formulaProblemText(problem, read, texts()));
  };
  // A blank is no value of the app: `format` of a currency would make a zero of it (D13).
  const written = (cell: unknown, row: unknown): string =>
    isBlank(cell) && isFormula(stored(row)) ? '' : format!(cell, row);
  return withFacts<unknown, Column>(
    { ...column, value, cellError, format: format && written },
    { stored, isWrong: (row) => problemIn(row) !== null },
  );
}
