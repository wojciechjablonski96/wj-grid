import type { WjGridCalculatedTexts } from '../../core/i18n/calculated-texts';
import type { NamedColumn } from '../../core/logic/expression-notation';
import { MOST_EXPRESSIONS } from '../../core/logic/expression-set';
import type { ExpressionFault, ExpressionProblem } from '../../core/logic/expression-tokens';

type FaultCode = ExpressionFault['code'];
/** A text for each thing that can be wrong. */
type FaultWords = {
  readonly [Code in FaultCode]: (
    fault: Extract<ExpressionFault, { readonly code: Code }>,
    texts: WjGridCalculatedTexts,
    context: WordContext,
  ) => string;
};

/** An expression as it was read, stored or as people see it. */
export interface ReadExpression {
  readonly text: string;
  readonly columns: readonly NamedColumn[];
  /** A piece of the text, with the headers people know. */
  readonly shown: (piece: string) => string;
}

interface WordContext {
  /** The wrong piece. */
  readonly part: string;
  readonly shown: ReadExpression['shown'];
  readonly headerOf: (id: string) => string;
}

const WORDS: FaultWords = {
  empty: (_, texts) => texts.emptyExpression,
  character: (_, texts, { part }) => texts.notExpected(part),
  unexpected: (_, texts, { part }) => texts.notExpected(part),
  name: ({ name }, texts) => texts.wordAlone(name),
  'open-text': (_, texts) => texts.openText,
  'open-column': (_, texts) => texts.openColumn,
  'missing-bracket': (_, texts) => texts.missingBracket,
  'decimal-sign': (_, texts, { part }) => texts.wrongDecimalSign(part),
  'missing-value': ({ after }, texts, { shown }) => texts.missingValue(shown(after)),
  chained: (_, texts) => texts.chainedComparison,
  function: ({ name }, texts) => texts.noFunction(name),
  column: ({ name }, texts) => texts.noColumn(name),
  ambiguous: ({ name, ids }, texts) =>
    texts.severalColumns(
      name,
      ids.map((id) => `[#${id}]`),
    ),
  'wrong-column': ({ id }, texts, { headerOf }) => texts.wrongColumn(headerOf(id)),
  circle: (_, texts) => texts.circle,
  arguments: ({ name, atLeast, atMost }, texts) => texts.wrongCount(name, atLeast, atMost),
  kind: ({ found, expected }, texts, { part }) => texts.wrongKind(part, found, expected),
  'too-long': (_, texts) => texts.tooLong,
  'too-many': (_, texts) => texts.tooMany(MOST_EXPRESSIONS),
};

/** Why an expression is wrong, in the words of the component (#886, D9). */
export function problemText(
  problem: ExpressionProblem,
  { text, columns, shown }: ReadExpression,
  texts: WjGridCalculatedTexts,
): string {
  // TypeScript does not see that the code and the text of a fault go together.
  const words = WORDS[problem.code] as (
    fault: ExpressionFault,
    texts: WjGridCalculatedTexts,
    context: WordContext,
  ) => string;
  return words(problem, texts, {
    part: shown(text.slice(problem.start, problem.end)),
    shown,
    headerOf: (id) => columns.find((column) => column.id === id)?.header ?? id,
  });
}
