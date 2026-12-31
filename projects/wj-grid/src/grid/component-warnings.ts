import { type Signal, afterRenderEffect } from '@angular/core';

/** What only a component next to the grid does, and there is none. */
interface ComponentPlaces {
  readonly isMissing: Signal<boolean>;
}

/**
 * Warns, in dev mode, about formulas that nothing calculates (#887, D2) and a pivot that nothing
 * makes (#888, D2). After a render, as the component may come after the grid; what is wrong with one
 * that is there it says itself.
 */
export function warnWithoutComponents(formulas: ComponentPlaces, pivoting: ComponentPlaces): void {
  warnOnce(formulas.isMissing, 'a column has "formulas" but no wj-grid-formulas is bound.');
  warnOnce(pivoting.isMissing, '"pivot" is set but no wj-grid-pivot is bound.');
}

function warnOnce(isMissing: Signal<boolean>, message: string): void {
  let isSaid = false;
  afterRenderEffect(() => {
    if (isMissing() && !isSaid) {
      isSaid = true;
      console.warn(`wj-grid: ${message}`);
    }
  });
}
