import type { ExpressionKind } from './expression-values';

/** The decimal sign of a text; where it is a comma, arguments have a semicolon between them. */
export type DecimalSign = '.' | ',';

/** What is wrong, without words: `problemText` makes them. */
export type ExpressionFault =
  | {
      readonly code:
        | 'empty'
        | 'character'
        | 'open-text'
        | 'open-column'
        | 'decimal-sign'
        | 'missing-bracket'
        | 'unexpected'
        | 'chained'
        | 'circle'
        | 'too-long'
        | 'too-many'
        /** The expression of a column names a row. */
        | 'other-rows'
        /** What is around a `:` is not two cells of one column. */
        | 'range'
        /** A range that is not between the brackets of a function that takes one. */
        | 'range-use';
    }
  /** `after` is what is before the missing value, or empty at the start. */
  | { readonly code: 'missing-value'; readonly after: string }
  /** A word without brackets, or the name of no function or column. */
  | { readonly code: 'name' | 'function' | 'column'; readonly name: string }
  | { readonly code: 'ambiguous'; readonly name: string; readonly ids: readonly string[] }
  /** The expression of that column is wrong. */
  | { readonly code: 'wrong-column'; readonly id: string }
  | {
      readonly code: 'arguments';
      readonly name: string;
      readonly atLeast: number;
      readonly atMost: number;
    }
  | {
      readonly code: 'kind';
      readonly expected: readonly ExpressionKind[];
      readonly found: ExpressionKind;
    };

/** A place in the text that a person reads; empty where something is missing. */
export interface ExpressionPlace {
  readonly start: number;
  readonly end: number;
}

export type ExpressionProblem = ExpressionFault & ExpressionPlace;

/** The row that a column is followed by, as in `[price]$12` or `[price]"R-12"` (#887, D4). */
export interface RowPart extends ExpressionPlace {
  /** A `$` is before it: a copy of the formula names the same row. */
  readonly isFixed: boolean;
  /** `address` is a place in the rows of the app, as people read it; `key` the `rowId`, as stored. */
  readonly kind: 'address' | 'key';
  readonly name: string;
}

export type TokenKind = 'number' | 'text' | 'column' | 'name' | 'symbol' | 'separator' | 'space';

/** A piece of the text of an expression. */
export interface ExpressionToken extends ExpressionPlace {
  readonly kind: TokenKind;
  /** As written. */
  readonly raw: string;
  /** What it stands for: the text without its quotes, the id of a column, a number with a point. */
  readonly value: string;
  /** Only of a column. */
  readonly row?: RowPart;
  /** Why it cannot be read; the rest of the text still can. */
  readonly problem?: ExpressionProblem;
}

type Piece = Pick<ExpressionToken, 'kind' | 'value' | 'row'> & { readonly fault?: ExpressionFault };

/**
 * One alternative for each kind of piece; the last one takes any character. The row of a column is
 * a part of its piece: in `[a]1,5` the comma is between arguments, also where it is the decimal sign.
 */
const PIECE =
  /(\s+)|(\d+(?:[.,]\d+)*)|("(?:[^"]|"")*"?)|(\[(?:[^\]]|\]\])*\]?)(\$?(?:\d+|"(?:[^"]|"")*"?))?|([\p{L}_][\p{L}\p{N}_]*)|(<>|<=|>=|[-+*/&=<>%():])|([,;])|./gsu;
/** The same, where a comma is always between arguments. */
const POINT_PIECE = new RegExp(PIECE.source.replace('[.,]', String.raw`\.`), PIECE.flags);

/** The pieces of an expression, spaces included: together they are the text. */
export function tokensOf(text: string, decimal: DecimalSign): readonly ExpressionToken[] {
  const pieces = text.matchAll(decimal === ',' ? PIECE : POINT_PIECE);
  return Array.from(pieces, (match) => {
    const raw = match[0];
    const place = { start: match.index, end: match.index + raw.length };
    const { fault, ...piece } = pieceOf(match, decimal);
    return { ...piece, ...place, raw, ...(fault && { problem: { ...fault, ...place } }) };
  });
}

function pieceOf(match: RegExpExecArray, decimal: DecimalSign): Piece {
  const [raw, space, number, text, column, row, name, symbol, separator] = match;
  if (number) {
    return numberPiece(raw, decimal);
  }
  if (text) {
    return enclosed('text', raw, '"', 'open-text');
  }
  if (column) {
    const piece = enclosed('column', column, ']', 'open-column');
    return row ? withRow(piece, row, match.index + column.length) : piece;
  }
  if (name) {
    return { kind: 'name', value: raw.toUpperCase() };
  }
  if (space || symbol) {
    return { kind: space ? 'space' : 'symbol', value: raw };
  }
  return separator
    ? { kind: 'separator', value: ',' }
    : { kind: 'symbol', value: raw, fault: { code: 'character' } };
}

function numberPiece(raw: string, decimal: DecimalSign): Piece {
  const [whole, decimals = '', ...rest] = raw.split(decimal);
  const isNumber = rest.length === 0 && /^\d+$/.test(whole + decimals);
  return isNumber
    ? { kind: 'number', value: raw.replace(decimal, '.') }
    : { kind: 'number', value: raw, fault: { code: 'decimal-sign' } };
}

function withRow(column: Piece, raw: string, start: number): Piece {
  const isFixed = raw.startsWith('$');
  const place = { isFixed, start, end: start + raw.length };
  const written = isFixed ? raw.slice(1) : raw;
  if (!written.startsWith('"')) {
    return { ...column, row: { ...place, kind: 'address', name: written } };
  }
  const { value, fault } = enclosed('text', written, '"', 'open-text');
  return { ...column, row: { ...place, kind: 'key', name: value }, ...(fault && { fault }) };
}

/** A text or a name between two signs, where the closing one is written twice to be part of it. */
function enclosed(
  kind: 'text' | 'column',
  raw: string,
  close: string,
  code: 'open-text' | 'open-column',
): Piece {
  const inside = raw.slice(1);
  // The sign is there twice each time it is part of the text, and once more to close it.
  const isClosed = inside.split(close).length % 2 === 0;
  return isClosed
    ? { kind, value: inside.slice(0, -1).replaceAll(close + close, close) }
    : { kind, value: inside, fault: { code } };
}
