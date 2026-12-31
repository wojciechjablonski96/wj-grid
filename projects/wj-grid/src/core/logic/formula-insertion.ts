import { type ExpressionToken, tokensOf } from './expression-tokens';
import { isFormula } from './formula-text';

/** A part of a text; empty where only a cursor is. */
export interface TextPart {
  readonly start: number;
  readonly end: number;
}

/** The signs that end a value, and the one that starts one. */
const ENDS: ReadonlySet<string> = new Set([')', '%']);
const STARTS: ReadonlySet<string> = new Set(['(']);

/**
 * Whether the text of a formula can have a reference in place of a part of it (#887, D20): what is
 * before it waits for a value, and what is after it starts none.
 */
export function takesReference(text: string, part: TextPart): boolean {
  if (!isFormula(text) || part.start === 0) {
    return false;
  }
  const before = piecesOf(text.slice(1, part.start)).at(-1);
  const after = piecesOf(text.slice(part.end))[0];
  return isBetweenValues(before, ENDS) && isBetweenValues(after, STARTS);
}

/** The decimal sign of the language does not matter: a comma at the end or the start is a separator. */
function piecesOf(text: string): readonly ExpressionToken[] {
  return tokensOf(text, '.').filter(({ kind }) => kind !== 'space');
}

/** Whether a piece is no part of a value; there is none at the start and at the end. */
function isBetweenValues(
  piece: ExpressionToken | undefined,
  partsOfValues: ReadonlySet<string>,
): boolean {
  if (piece === undefined) {
    return true;
  }
  const isSign = piece.kind === 'separator' || piece.kind === 'symbol';
  return isSign && !piece.problem && !partsOfValues.has(piece.value);
}
