import {
  type ExpressionNotation,
  shownExpression,
  shownTokens,
  storedExpression,
  storedTokens,
} from './expression-notation';
import type { ExpressionToken } from './expression-tokens';
import type { WjGridColumnBase } from '../model/wj-grid-column-base';

const SIGN = '=';

/** The most characters of a stored formula, with its sign. */
export const MOST_FORMULA_CHARACTERS = 2000;

/**
 * Whether a text of the column that starts with `=` is a formula (#887, D2). Not where a `format`
 * writes the texts: formulas read a text as it is shown, so a result would be no value of the column.
 */
export function hasFormulas<T>({ formulas, type, format }: WjGridColumnBase<T>): boolean {
  return formulas === true && !((type ?? 'text') === 'text' && format);
}

/** Whether the value of a cell in a column with formulas is one (#887, D2). */
export function isFormula(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(SIGN);
}

/** The pieces of a stored formula, whose rows are named by their keys. */
export function formulaTokens(stored: string): readonly ExpressionToken[] {
  return storedTokens(stored, MOST_FORMULA_CHARACTERS);
}

/** The pieces of a formula as a person wrote it. */
export function writtenTokens(
  written: string,
  notation: ExpressionNotation,
): readonly ExpressionToken[] {
  return shownTokens(written, notation, MOST_FORMULA_CHARACTERS - SIGN.length);
}

/** The text to save in the row. */
export function storedFormula(tokens: readonly ExpressionToken[]): string {
  return SIGN + storedExpression(tokens);
}

/** A stored formula as a person reads and changes it. */
export function shownFormula(stored: string, notation: ExpressionNotation): string {
  return shownExpression(stored, notation);
}
