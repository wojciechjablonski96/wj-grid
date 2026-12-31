import { afterRenderEffect } from '@angular/core';
import type { FormulaPlaces } from './formula-places';

/**
 * Warns, in dev mode, about formulas that nothing calculates (#887, D2). After a render, as the
 * component may come after the grid; what it cannot calculate it says itself.
 */
export function warnWithoutFormulas({ isMissing }: Pick<FormulaPlaces, 'isMissing'>): void {
  let isSaid = false;
  afterRenderEffect(() => {
    if (isMissing() && !isSaid) {
      isSaid = true;
      console.warn('wj-grid: a column has "formulas" but no wj-grid-formulas is bound.');
    }
  });
}
