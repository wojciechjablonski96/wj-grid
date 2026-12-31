import type { WjGridFormulaTexts } from '../i18n/formula-texts';
import type { ExpressionNotation, NamedColumn } from './expression-notation';
import type { ExpressionPlace, ExpressionToken, RowPart } from './expression-tokens';
import { parseExpression } from './expression-tree';
import type { FormulaProblem } from './formula-problem';
import { writtenProblemText } from './formula-problem-text';
import { formulaTokens, storedFormula, writtenTokens } from './formula-text';
import type { FormulaNote } from './formula-writing';
import type { SheetRows } from './sheet-rows';

/** What a person sees while they write a formula. */
export interface WritingSheet<T> {
  readonly notation: ExpressionNotation;
  readonly rows: SheetRows<T>;
  /** The calculated columns, which formulas cannot use. */
  readonly calculated: readonly NamedColumn[];
}

/** A text whose form, headers and rows are right. */
export interface WrittenFormula {
  readonly stored: string;
  readonly tokens: readonly ExpressionToken[];
}

/**
 * Reads what a person wrote (#887, D13, D15). A key without a row is wrong, unless it is one of
 * `known`: those that were in the text already.
 */
export function readWritten<T>(
  text: string,
  sheet: WritingSheet<T>,
  known: ReadonlySet<string>,
  texts: WjGridFormulaTexts,
): WrittenFormula | { readonly problem: FormulaNote } {
  const tokens = writtenTokens(text, sheet.notation);
  const parsed = parseExpression(tokens);
  const problem = 'problem' in parsed ? parsed.problem : missingRow(tokens, sheet.rows, known);
  if (!problem) {
    return { stored: storedFormula(tokens), tokens };
  }
  const read = { text, columns: sheet.notation.columns, calculated: sheet.calculated };
  const { start, end } = problem;
  return { problem: { text: writtenProblemText(problem, read, texts), start, end } };
}

/** Where a piece of the stored text is in the one that a person wrote. */
export function writtenPlace(
  { start, end }: ExpressionPlace,
  { stored, tokens }: WrittenFormula,
): ExpressionPlace {
  // Only the spaces around it are not the same, and the names and the lengths of the others.
  const pieces = formulaTokens(stored).filter(isPiece);
  const written = tokens.filter(isPiece);
  const first = written[pieces.findIndex((piece) => piece.end > start)] ?? written.at(-1);
  const last = written[pieces.filter((piece) => piece.start < end).length - 1] ?? first;
  return { start: first.start, end: Math.max(first.end, last.end) };
}

/** The keys that a stored formula has in it. */
export function keysIn(stored: string): ReadonlySet<string> {
  const rows = formulaTokens(stored).map(({ row }) => row);
  return new Set(rows.flatMap((row) => (row?.kind === 'key' ? [row.name] : [])));
}

function isPiece({ kind }: ExpressionToken): boolean {
  return kind !== 'space';
}

/** The first row that is named and is not there. An address that has one is a key by now. */
export function missingRow<T>(
  tokens: readonly ExpressionToken[],
  rows: SheetRows<T>,
  known: ReadonlySet<string>,
): FormulaProblem | null {
  const isMissing = ({ kind, name }: RowPart): boolean =>
    kind === 'address' || (!known.has(name) && rows.addressOf(name) === null);
  const row = tokens.map((token) => token.row).find((part) => part && isMissing(part));
  if (!row) {
    return null;
  }
  const { kind, name, start, end } = row;
  return rows.hasKeys
    ? { code: kind === 'key' ? 'key' : 'row', name, start, end }
    : { code: 'no-row-ids', start, end };
}
