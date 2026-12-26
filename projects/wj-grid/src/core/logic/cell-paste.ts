import { isControlColumn } from './control-columns';
import type { WjGridTexts } from '../i18n/wj-grid-texts';
import type { WjGridCellChange } from '../model/wj-grid-cells-change';
import { isEditableAt, isSameValue } from './cell-fill';
import type { CellRect } from './cell-range';
import { type DataItem, isAppRow } from './group-rows';
import type { TextTable } from './clipboard-table';
import { refusalOf } from './cell-validation';
import { type TextReader, textReader } from './parse-text';
import type { WjGridResolvedColumn } from './resolve-column';

/** What the grid put in the clipboard, with the values behind the text (#277, D5). */
export interface CopiedCells {
  readonly text: string;
  readonly columnIds: readonly string[];
  /**
   * By row and column; `null` for a cell that has only its text: of a group row (#285), or under
   * another one (#288).
   */
  readonly values: readonly (readonly (ExactValue | null)[])[];
}

export interface PasteInput<T> {
  readonly block: TextTable;
  /** The copy the block comes from, when it is one of this grid. */
  readonly copied: CopiedCells | null;
  readonly marked: CellRect;
  /** The rows of the page and the shown columns, which `marked` counts by. */
  readonly rows: readonly DataItem<T>[];
  /** Whether a cell takes a value: the text for one that does not is refused. */
  mayWrite?(row: T, columnId: string): boolean;
  readonly columns: readonly WjGridResolvedColumn<T>[];
  readonly locale: string;
  readonly texts: Pick<WjGridTexts, 'yes' | 'no'>;
}

export interface PasteResult<T> {
  readonly changes: readonly WjGridCellChange<T>[];
  /** How many cells took their text, those that had the value already too. */
  readonly pasted: number;
  /** How many could not: not editable, not readable, not valid, or outside the grid. */
  readonly refused: number;
  /** The cells covered, inside the grid. */
  readonly target: CellRect;
}

/** A column a paste may reach. */
interface PasteColumn<T> {
  /** Its place among the shown columns. */
  readonly place: number;
  readonly column: WjGridResolvedColumn<T>;
  readonly reader: TextReader<T>;
}

/** A value in a box, as it may be `undefined`. */
export interface ExactValue {
  readonly value: unknown;
}

/** The change of a cell; `same` when it has the value already. */
type Outcome<T> = WjGridCellChange<T> | 'same' | 'refused' | 'missing';

/** What pasting a block on the marked cells changes (#277, D4 to D8). */
export function pasteBlock<T>(input: PasteInput<T>): PasteResult<T> {
  const { block, marked, rows } = input;
  const columns = columnsFrom(input);
  const blockWidth = block.reduce((widest, texts) => Math.max(widest, texts.length), 0);
  const markedWidth = columns.filter(({ place }) => place <= marked.lastColumn).length;
  const height = coveredLength(marked.lastRow - marked.firstRow + 1, block.length);
  const width = coveredLength(markedWidth, blockWidth);

  // Only what is inside the grid is gone through: the clipboard may hold far more.
  const targetRows = rows.slice(marked.firstRow, marked.firstRow + height);
  const targetColumns = columns.slice(0, width);
  const mayWrite = (row: T, columnId: string): boolean => input.mayWrite?.(row, columnId) ?? true;
  const outcomes = targetRows.flatMap((row, down) =>
    targetColumns.map((target, across) => {
      const from = { line: down % block.length, column: across % blockWidth };
      const text = block[from.line][from.column];
      // A short row changes nothing where its cells are missing.
      if (text === undefined) {
        return 'missing';
      }
      return isAppRow(row) && mayWrite(row, target.column.id)
        ? pasteCell(target, row, text, exactValue(input.copied, target.column.id, from))
        : 'refused';
    }),
  );
  const refused = outcomes.filter((outcome) => outcome === 'refused').length;
  const inside = outcomes.filter((outcome) => outcome !== 'missing').length;
  const repeats = (height / block.length) * (width / blockWidth);
  const covered = repeats * block.reduce((count, texts) => count + texts.length, 0);
  return {
    changes: outcomes.filter((outcome) => typeof outcome === 'object'),
    pasted: inside - refused,
    refused: refused + covered - inside,
    target: {
      ...marked,
      lastRow: marked.firstRow + targetRows.length - 1,
      lastColumn: targetColumns.at(-1)!.place,
    },
  };
}

/** The data columns from the first marked one on. */
function columnsFrom<T>({ columns, marked, locale, texts }: PasteInput<T>): PasteColumn<T>[] {
  return columns
    .map((column, place) => ({ column, place }))
    .filter(({ column, place }) => place >= marked.firstColumn && !isControlColumn(column.source))
    .map(({ column, place }) => ({ column, place, reader: textReader(column, locale, texts) }));
}

/** How far a block goes: over all the marked cells when it fits a whole number of times. */
function coveredLength(marked: number, block: number): number {
  return marked % block === 0 ? marked : block;
}

/** The copied value; `null` when the text must be read. */
function exactValue(
  copied: CopiedCells | null,
  columnId: string,
  from: { readonly line: number; readonly column: number },
): ExactValue | null {
  const isSameColumn = copied?.columnIds[from.column] === columnId;
  return isSameColumn ? copied.values[from.line][from.column] : null;
}

/** What one cell of the target gets: the first rule of D4 that applies decides. */
function pasteCell<T>(
  { column, reader }: PasteColumn<T>,
  row: T,
  text: string,
  exact: ExactValue | null,
): Outcome<T> {
  if (!isEditableAt(column.source, row)) {
    return 'refused';
  }
  if (!exact && reader.isShown(text, row)) {
    return 'same';
  }
  const value = exact ? exact.value : reader.read(text, row);
  if (!exact && value === undefined) {
    return 'refused';
  }
  const previous = column.value(row);
  if (isSameValue(value, previous)) {
    return 'same';
  }
  const isRefused = refusalOf(column, value, row) !== null;
  return isRefused ? 'refused' : { row, columnId: column.id, value, previous };
}
