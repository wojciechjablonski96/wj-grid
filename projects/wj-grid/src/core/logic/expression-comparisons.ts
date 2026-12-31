import { isSameNumber } from './expression-numbers';
import type { ExpressionKind, ExpressionValue } from './expression-values';
import { textFold } from './text-fold';
import { textOrder } from './text-order';

/** Compares two values of a kind that are not blank. */
export interface Comparison {
  isSame(a: ExpressionValue, b: ExpressionValue): boolean;
  order(a: ExpressionValue, b: ExpressionValue): number;
}

/** Texts are equal as for a filter, and have the order of the sort. */
export function comparisonsByKind(locale: string): Readonly<Record<ExpressionKind, Comparison>> {
  const fold = textFold(locale);
  const { compare } = textOrder(locale);
  const exact: Comparison = {
    isSame: (a, b) => a === b,
    order: (a, b) => (a! < b! ? -1 : Number(a !== b)),
  };
  return {
    text: {
      isSame: (a, b) => fold(a as string) === fold(b as string),
      order: (a, b) => compare(a as string, b as string),
    },
    number: {
      isSame: (a, b) => isSameNumber(a as number, b as number),
      order: (a, b) => (isSameNumber(a as number, b as number) ? 0 : (a as number) - (b as number)),
    },
    date: exact,
    boolean: exact,
  };
}
