import type { WjGridFormulaTexts } from '../i18n/formula-texts';
import {
  type ExpressionNotation,
  type NamedColumn,
  shownColumn,
  shownExpression,
} from './expression-notation';
import type { ExpressionFault } from './expression-tokens';
import type { FormulaProblem } from './formula-problem';
import { problemText } from './problem-text';

/** A stored formula, and what is needed to say what is wrong in it. */
export interface StoredFormula {
  readonly stored: string;
  readonly notation: ExpressionNotation;
  /** The calculated columns, which formulas cannot use. */
  readonly calculated: readonly NamedColumn[];
}

/** Why a formula is wrong, in the words of `wj-grid-formulas` (#887, D13). */
export function formulaProblemText(
  problem: FormulaProblem,
  { stored, notation, calculated }: StoredFormula,
  texts: WjGridFormulaTexts,
): string {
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
      return texts.wrongCell(shownColumn(problem.id, notation.columns) + (problem.address ?? ''));
    default: {
      const header = calculatedHeader(problem, calculated);
      return header === undefined
        ? problemText(problem, { ...shownBy(notation), text: stored }, texts)
        : texts.calculatedColumn(header);
    }
  }
}

function shownBy(notation: ExpressionNotation) {
  return {
    columns: notation.columns,
    shown: (piece: string) => shownExpression(piece, notation),
  };
}

function calculatedHeader(
  fault: ExpressionFault,
  calculated: readonly NamedColumn[],
): string | undefined {
  return fault.code === 'column'
    ? calculated.find(({ id }) => id === fault.name)?.header
    : undefined;
}
