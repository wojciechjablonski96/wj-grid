import { signal } from '@angular/core';
import type { WjGridFormulaTexts } from '../../core/i18n/formula-texts';
import { shownColumn } from '../../core/logic/expression-notation';
import { takesReference } from '../../core/logic/formula-insertion';
import { liftFormula, placeFormula } from '../../core/logic/formula-moves';
import type { FormulaProblem } from '../../core/logic/formula-problem';
import { formulaProblemText } from '../../core/logic/formula-problem-text';
import type { FormulaRevision } from '../../core/logic/formula-revision';
import type { TriedCell } from '../../core/logic/formula-sheet';
import { formulaTokens, isFormula, shownFormula } from '../../core/logic/formula-text';
import type {
  FormulaBlocks,
  FormulaDraft,
  FormulaEntry,
  FormulaNote,
  FormulaPlace,
  FormulaReading,
  LiftedContent,
} from '../../core/logic/formula-writing';
import type { SheetRows } from '../../core/logic/sheet-rows';
import {
  type WritingSheet,
  type WrittenFormula,
  keysIn,
  missingRow,
  readWritten,
  writtenPlace,
} from '../../core/logic/written-formula';
import type { SheetResults } from './sheet-results';
import type { SourceColumn } from './sheet-source';

/** The cell of an open field. */
interface OpenPlace extends FormulaPlace {
  /** `false` for a pinned copy of a row: the row with its key is another one. */
  readonly isInSheet: boolean;
}

/** What an entry would put in its cell; `null` is a formula that names a row outside the sheet. */
type EntryContent = WrittenFormula | { readonly problem: FormulaNote } | HeldValue | null;

interface HeldValue {
  readonly value: unknown;
}

type StayingCodes = ReadonlySet<FormulaProblem['code']>;

/** A cell that it reads can be repaired next, and only the keys that were there may miss a row. */
const STAY_IN_DRAFT: StayingCodes = new Set(['key', 'wrong-cell']);
/** Whether there is a circle is known only when all the cells of a block are in. */
const STAY_IN_BLOCK: StayingCodes = new Set(['key', 'wrong-cell', 'circle']);

const NO_KEYS: ReadonlySet<string> = new Set();

/** Reads the formulas that people copy, paste, fill and write, before they are saved (#887, D23). */
export class FormulaWriting implements FormulaBlocks {
  /** The rows as they were when a field was opened; `null` while none is open (D15). */
  private readonly frozen = signal<SheetRows<unknown> | null>(null);

  constructor(
    private readonly results: SheetResults,
    private readonly texts: () => WjGridFormulaTexts,
  ) {}

  /** The number of a row, as the open field reads it; `null` for one that is not in the sheet. */
  addressOf(row: unknown): number | null {
    if (!this.isInSheet(row)) {
      return null;
    }
    const frozen = this.frozen();
    // Without keys no other row can be named, so there is nothing to keep in place.
    return frozen?.hasKeys ? frozen.addressOfSame(row) : this.results.addressOf(row);
  }

  lift({ row, columnId }: FormulaPlace): LiftedContent {
    const stored = this.formulaIn(row, columnId);
    return {
      lifted:
        stored === null ? null : liftFormula(stored, this.addressIn(row), this.results.rows()),
    };
  }

  readBlock(entries: readonly FormulaEntry[]): readonly FormulaReading[] {
    return this.readContents(
      entries,
      entries.map((entry) => this.contentOf(entry)),
    );
  }

  /** A refused formula is not in its cell, so what reads that cell is read again without it. */
  private readContents(
    entries: readonly FormulaEntry[],
    contents: readonly EntryContent[],
  ): readonly FormulaReading[] {
    const readings = this.readTogether(entries, contents);
    const kept = contents.map((content, index) => keptOf(content, readings[index]));
    const isRefusedNow = kept.some((content, index) => content !== contents[index]);
    return isRefusedNow ? this.readContents(entries, kept) : readings;
  }

  private readTogether(
    entries: readonly FormulaEntry[],
    contents: readonly EntryContent[],
  ): readonly FormulaReading[] {
    const tried = entries.flatMap((entry, index) => this.triedCell(entry, contents[index]) ?? []);
    const revision = this.results.trying(tried);
    const sheet = this.results.writing();
    return entries.map((entry, index) => {
      const content = contents[index];
      if (content && 'stored' in content) {
        return this.readingOf(entry, content, { revision, sheet, staying: STAY_IN_BLOCK });
      }
      const isValue = content !== null && 'value' in content;
      return {
        stored: null,
        result: isValue ? content.value : null,
        problem: isValue ? null : (content?.problem ?? null),
      };
    });
  }

  open({ row, columnId }: FormulaPlace): FormulaDraft {
    const sheet = this.results.writing();
    const stored = this.formulaIn(row, columnId) ?? '';
    const known = keysIn(stored);
    const own: OpenPlace = { row, columnId, isInSheet: this.isInSheet(row) };
    this.frozen.set(sheet.rows);
    return {
      shown: shownFormula(stored, sheet.notation),
      read: (text) => this.readDraft(own, text, sheet, known),
      referenceTo: (place, text, part) =>
        takesReference(text, part)
          ? referenceTo({ ...place, isInSheet: this.isInSheet(place.row) }, own, sheet)
          : null,
      close: () => this.frozen.set(null),
    };
  }

  private readDraft(
    { row, columnId, isInSheet }: OpenPlace,
    text: string,
    sheet: WritingSheet<unknown>,
    known: ReadonlySet<string>,
  ): FormulaReading {
    const written = readWritten(text, sheet, known, this.texts());
    if ('problem' in written) {
      return { stored: null, result: null, problem: written.problem };
    }
    // The object of the row may be another one since the field was opened.
    const rows = this.results.rows();
    // The row that a text names can go while the field is open.
    const lost = missingRow(formulaTokens(written.stored), rows, known);
    if (lost) {
      return { stored: null, result: null, problem: this.noteOf(lost, written, sheet) };
    }
    const address = isInSheet ? rows.addressOfSame(row) : null;
    const place = { row: address === null ? row : rows.all[address - 1], columnId };
    const revision = this.results.trying([{ ...place, cell: { formula: written.stored } }]);
    return this.readingOf(place, written, { revision, sheet, staying: STAY_IN_DRAFT });
  }

  private readingOf(
    { row, columnId }: FormulaPlace,
    written: WrittenFormula,
    { revision, sheet, staying }: Trial,
  ): FormulaReading {
    const { value, problem } = revision.resultOf(row, columnId)!;
    if (!problem) {
      return { stored: written.stored, result: value, problem: null };
    }
    return {
      stored: staying.has(problem.code) ? written.stored : null,
      result: null,
      problem: this.noteOf(problem, written, sheet),
    };
  }

  private noteOf(
    problem: FormulaProblem,
    written: WrittenFormula,
    sheet: WritingSheet<unknown>,
  ): FormulaNote {
    const said = this.withAddressIn(sheet.rows, problem);
    const text = formulaProblemText(said, { ...sheet, stored: written.stored }, this.texts());
    return { text, ...writtenPlace(problem, written) };
  }

  /** The wrong cell that it reads is named by the numbers on the screen. */
  private withAddressIn(shown: SheetRows<unknown>, problem: FormulaProblem): FormulaProblem {
    const rows = this.results.rows();
    if (problem.code !== 'wrong-cell' || problem.address === null || rows === shown) {
      return problem;
    }
    const key = rows.keyAt(problem.address);
    return { ...problem, address: key === null ? problem.address : shown.addressOf(key) };
  }

  private contentOf({ row, columnId, content }: FormulaEntry): EntryContent {
    if ('value' in content) {
      return content;
    }
    if (!this.column(columnId)?.hasFormulas) {
      return null;
    }
    if ('text' in content) {
      return readWritten(content.text, this.results.writing(), NO_KEYS, this.texts());
    }
    const { lifted } = content;
    const stored = lifted && placeFormula(lifted, this.addressIn(row), this.results.rows());
    return stored === null ? null : { stored, tokens: formulaTokens(stored) };
  }

  private triedCell(
    { row, columnId }: FormulaPlace,
    content: EntryContent,
  ): TriedCell<unknown> | null {
    const column = this.column(columnId);
    if (!column || !content || 'problem' in content) {
      return null;
    }
    const cell =
      'stored' in content ? { formula: content.stored } : column.cellOf(content.value, row);
    return { row, columnId, cell };
  }

  private formulaIn(row: unknown, columnId: string): string | null {
    const column = this.column(columnId);
    const held = column?.hasFormulas ? column.stored(row) : null;
    return isFormula(held) ? held : null;
  }

  /** Not a pinned copy of a row, which has the key of the row but cells of its own. */
  private isInSheet(row: unknown): boolean {
    return this.results.addressOf(row) !== null;
  }

  private addressIn(row: unknown): number | null {
    return this.results.addressOf(row);
  }

  private column(id: string): SourceColumn | undefined {
    return this.results.source().columns.get(id);
  }
}

/** How a formula of a row names a cell; `null` for one that it cannot. */
function referenceTo(
  { row, columnId, isInSheet }: OpenPlace,
  own: OpenPlace,
  { rows, notation: { columns } }: WritingSheet<unknown>,
): string | null {
  const address = rows.addressOfSame(row);
  const hasOwnAddress = address !== null && address === rows.addressOfSame(own.row);
  // The object of the row may be another one since the field was opened.
  const isOwnRow = row === own.row || (hasOwnAddress && isInSheet === own.isInSheet);
  const isKnown = isOwnRow || (isInSheet && address !== null && rows.hasKeys);
  if (!isKnown || columns.every(({ id }) => id !== columnId)) {
    return null;
  }
  return shownColumn(columnId, columns) + (isOwnRow ? '' : address);
}

/** What stays of an entry: when its formula is refused, only why. */
function keptOf(content: EntryContent, { stored, problem }: FormulaReading): EntryContent {
  const isRefused = content !== null && 'stored' in content && stored === null;
  return isRefused && problem ? { problem } : content;
}

/** A revision with what is written in place, and how it is told to people. */
interface Trial {
  readonly revision: FormulaRevision<unknown>;
  readonly sheet: WritingSheet<unknown>;
  /** The codes of what may be saved although it is wrong. */
  readonly staying: StayingCodes;
}
