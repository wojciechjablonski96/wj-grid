import type {
  WjGridCalculatedFunctionName,
  WjGridCalculatedTexts,
} from '../../core/i18n/calculated-texts';
import { type ExpressionNotation, shownColumn } from '../../core/logic/expression-notation';

/** Something that the dialog can put in the expression (#886, D12). */
export interface Insertion {
  readonly key: string;
  /** What the list says. */
  readonly label: string;
  readonly piece: string;
  /** How far from the end of the piece the cursor goes: into the brackets of a function. */
  readonly cursorBack: number;
  /** What it does; empty for a column. */
  readonly help: string;
}

/** The columns, but the one that is written. */
export function columnInsertions(
  { columns }: ExpressionNotation,
  ownId: string | undefined,
): readonly Insertion[] {
  return columns
    .filter(({ id }) => id !== ownId)
    .map(({ id, header }) => {
      const piece = shownColumn(id, columns);
      // A header that several columns have does not say which one it is.
      const label = piece.startsWith('[#') ? `${header} (#${id})` : header;
      return { key: `column:${id}`, label, piece, cursorBack: 0, help: '' };
    });
}

export function functionInsertions(
  { functions }: WjGridCalculatedTexts,
  { decimal }: ExpressionNotation,
): readonly Insertion[] {
  const separator = decimal === ',' ? '; ' : ', ';
  return (Object.keys(functions) as WjGridCalculatedFunctionName[]).map((name) => {
    const { values, gives } = functions[name];
    return {
      key: `function:${name}`,
      label: name,
      piece: `${name}()`,
      cursorBack: values.length > 0 ? 1 : 0,
      help: `${name}(${values.join(separator)}): ${gives}`,
    };
  });
}
