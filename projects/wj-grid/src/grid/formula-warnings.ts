import { afterRenderEffect } from '@angular/core';
import type { WjGridColumn } from '../core/angular/wj-grid-column';
import { hasFormulas } from '../core/logic/formula-text';
import type { FormulaPlaces } from './formula-places';

/** Why the formulas of a grid are not calculated; `null` when they are. */
type NotCalculated = keyof typeof NOT_CALCULATED | null;

const NOT_CALCULATED = {
  component: 'a column has "formulas" but no wj-grid-formulas is bound to this grid.',
  remote: '"formulas" are not calculated with "remote"; send their results.',
} as const;

/**
 * Warns, in dev mode, about columns whose formulas are texts (#887, D2, D18). After a render, as the
 * component may come after the grid.
 */
export function warnOfFormulas(formulas: FormulaPlaces): void {
  const warned = new Set<string>();
  afterRenderEffect(() => {
    const problems = formulaProblems(formulas.port.appColumns(), formulas.notCalculated());
    for (const problem of problems.filter((text) => !warned.has(text))) {
      warned.add(problem);
      console.warn(`wj-grid: ${problem}`);
    }
  });
}

/** What is said of these columns, without the name of the grid. */
export function formulaProblems(
  columns: readonly WjGridColumn<unknown>[],
  notCalculated: NotCalculated,
): readonly string[] {
  const ignored = columns
    .filter((column) => column.formulas && !hasFormulas(column))
    .map(
      ({ id }) =>
        `column "${id}" has "formulas" and a "format" of texts, which formulas cannot read; its ` +
        'formulas stay texts.',
    );
  return notCalculated && columns.some((column) => hasFormulas(column))
    ? [...ignored, NOT_CALCULATED[notCalculated]]
    : ignored;
}
