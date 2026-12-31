import type { DecimalSign } from './expression-tokens';

/** The decimal sign of a language, where it is a comma; a point for all the others. */
export function decimalSignOf(locale: string): DecimalSign {
  const parts = new Intl.NumberFormat(locale).formatToParts(1.5);
  return parts.some(({ type, value }) => type === 'decimal' && value === ',') ? ',' : '.';
}
