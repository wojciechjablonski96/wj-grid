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

/**
 * Two rows whose keys differ and have the same text, as `12` and `"12"`: a formula finds a row by
 * the text of its key, so it reads the first one (#887, D6). `null` without them, and for equal keys:
 * the grid warns of those.
 */
export function sameTextProblem(keys: readonly (string | number)[]): string | null {
  const keysByText = new Map<string, string | number>();
  for (const key of keys) {
    const text = String(key);
    if ((keysByText.get(text) ?? key) !== key) {
      return (
        `two rows have keys with the same text, "${text}", and a formula that names it reads the ` +
        'first one; give each row a key that differs as a text.'
      );
    }
    keysByText.set(text, key);
  }
  return null;
}
