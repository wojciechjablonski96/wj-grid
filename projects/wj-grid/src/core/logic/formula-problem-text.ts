import type { WjGridFormulaTexts } from '../i18n/formula-texts';
import {
  type ExpressionNotation,
  type NamedColumn,
  nameKey,
  shownColumn,
  shownExpression,
} from './expression-notation';
import type { FormulaProblem } from './formula-problem';
import { type ReadExpression, problemText } from './problem-text';

/** A stored formula, and what is needed to say what is wrong in it. */
export interface StoredFormula {
  readonly stored: string;
  readonly notation: ExpressionNotation;
  /** The calculated columns, which formulas cannot use. */
  readonly calculated: readonly NamedColumn[];
}

/** The text that a person wrote. */
export interface WrittenText extends Pick<StoredFormula, 'calculated'> {
  readonly text: string;
  readonly columns: readonly NamedColumn[];
}

/** Why a formula is wrong, in the words of `wj-grid-formulas` (#887, D13). */
export function formulaProblemText(
  problem: FormulaProblem,
  { stored, notation, calculated }: StoredFormula,
  texts: WjGridFormulaTexts,
): string {
  const named = calculated.find(({ id }) => problem.code === 'column' && id === problem.name);
  const shown = (piece: string): string => shownExpression(piece, notation);
  const read = { text: stored, columns: notation.columns, shown };
  return named ? texts.calculatedColumn(named.header) : textOf(problem, read, texts);
}

/** Why a text is no formula, with its places as people see them. */
export function writtenProblemText(
  problem: FormulaProblem,
  { text, columns, calculated }: WrittenText,
  texts: WjGridFormulaTexts,
): string {
  const named = calculated.find(
    ({ header }) => problem.code === 'column' && nameKey(header) === nameKey(problem.name),
  );
  const read = { text, columns, shown: (piece: string) => piece };
  return named ? texts.calculatedColumn(named.header) : textOf(problem, read, texts);
}

function textOf(problem: FormulaProblem, read: ReadExpression, texts: WjGridFormulaTexts): string {
  switch (problem.code) {
    case 'row':
      return texts.noRow(problem.name);
    case 'key':
      return texts.noRowKey(problem.name);
    case 'no-row-ids':
      return texts.noRowIds;
    case 'no-address':
      return texts.noAddress;
    case 'too-many-cells':
      return texts.tooManyCells;
    case 'wrong-cell':
      return texts.wrongCell(shownColumn(problem.id, read.columns) + (problem.address ?? ''));
    default:
      return problemText(problem, read, texts);
  }
}
