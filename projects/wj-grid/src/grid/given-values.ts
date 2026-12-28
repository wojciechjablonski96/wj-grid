import { type Signal, isSignal } from '@angular/core';
import type { WjGridColumn } from '../core/angular/wj-grid-column';
import type { WjGridTexts } from '../core/i18n/wj-grid-texts';
import type { DistinctValue } from '../core/logic/distinct-values';

/** A list input, or a signal of one, as the list. */
export function unwrap<T>(input: readonly T[] | Signal<readonly T[]>): readonly T[] {
  return isSignal(input) ? input() : input;
}

/** The values a column says it has; those of a `boolean` one are known. */
export function givenValues<T>(
  column: WjGridColumn<T>,
  texts: WjGridTexts,
): readonly DistinctValue[] {
  if (column.filterValues) {
    const values = unwrap(column.filterValues);
    return values.map(({ key, label }) => ({ key, text: label, count: null }));
  }
  const yesNoBlank: readonly DistinctValue[] = [
    { key: 'true', text: texts.yes, count: null },
    { key: 'false', text: texts.no, count: null },
    { key: null, text: '', count: null },
  ];
  return column.type === 'boolean' ? yesNoBlank : [];
}
