import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import { hasFormulas } from '../../core/logic/formula-text';

/** What the app should know of its columns with `formulas`: why they stay texts (#887, D2, D18). */
export function formulaProblems(
  columns: readonly WjGridColumn<unknown>[],
  isRemote: boolean,
): readonly string[] {
  const ignored = columns
    .filter((column) => column.formulas && !hasFormulas(column))
    .map(
      ({ id }) =>
        `column "${id}" has "formulas" and a "format" of texts, which formulas cannot read; its ` +
        'formulas stay texts.',
    );
  return isRemote && columns.some((column) => hasFormulas(column))
    ? [...ignored, 'formulas are not calculated with "remote"; send their results.']
    : ignored;
}
