import { writtenRow } from './expression-notation';
import { type ExpressionToken, tokensOf } from './expression-tokens';
import { MOST_FORMULA_CHARACTERS } from './formula-text';
import type { SheetRows } from './sheet-rows';

/** A formula away from its cell, with the rows it names as distances from its own (#887, D7). */
export type LiftedFormula = readonly LiftedPiece[];

/** A text that stays as it is, or a column followed by the distance to its row. */
type LiftedPiece = string | { readonly column: string; readonly distance: number | null };

/** Takes a formula from the row with this address; `null` is a row that is not in the sheet. */
export function liftFormula<T>(
  stored: string,
  address: number | null,
  rows: SheetRows<T>,
): LiftedFormula {
  // One that is too long is wrong anyway, and could be of any length.
  return stored.length > MOST_FORMULA_CHARACTERS
    ? [stored]
    : tokensOf(stored, '.').map((token) => liftedPiece(token, address, rows));
}

/** The text for another row, or `null` when a row it would name is not there. */
export function placeFormula<T>(
  lifted: LiftedFormula,
  address: number | null,
  rows: SheetRows<T>,
): string | null {
  let text = '';
  for (const piece of lifted) {
    const placed = typeof piece === 'string' ? piece : placedColumn(piece, address, rows);
    if (placed === null) {
      return null;
    }
    text += placed;
  }
  return text;
}

function liftedPiece<T>(
  { raw, start, row, problem }: ExpressionToken,
  address: number | null,
  rows: SheetRows<T>,
): LiftedPiece {
  const moves = !problem && row?.kind === 'key' && !row.isFixed;
  const named = moves ? rows.addressOf(row.name) : null;
  if (!row || named === null) {
    return raw;
  }
  const column = raw.slice(0, row.start - start);
  return { column, distance: address === null ? null : named - address };
}

function placedColumn<T>(
  { column, distance }: Exclude<LiftedPiece, string>,
  address: number | null,
  rows: SheetRows<T>,
): string | null {
  const name = address === null || distance === null ? null : rows.keyAt(address + distance);
  return name === null ? null : column + writtenRow({ isFixed: false, kind: 'key', name });
}
