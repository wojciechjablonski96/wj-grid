import type { TextPart } from './formula-insertion';
import type { LiftedFormula } from './formula-moves';

/** A cell, for who writes a formula in it. */
export interface FormulaPlace {
  readonly row: unknown;
  readonly columnId: string;
}

/** A formula that moves; `null` where formulas are not calculated: it can be placed nowhere (D2). */
export interface LiftedContent {
  readonly lifted: LiftedFormula | null;
}

/** What a block puts in a cell: a formula that moves, a text to read as one, or a value. */
export type FormulaContent =
  LiftedContent | { readonly text: string } | { readonly value: unknown };

export interface FormulaEntry extends FormulaPlace {
  readonly content: FormulaContent;
}

/** What is wrong, and where in the text that a person wrote. */
export interface FormulaNote {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

/** What a text is, read as the formula of a cell. */
export interface FormulaReading {
  /** The text to save; `null` when the cell may not get it. */
  readonly stored: string | null;
  readonly result: unknown;
  /** Also of one that may be saved: it reads a cell that is wrong, or it is in a circle of a block. */
  readonly problem: FormulaNote | null;
}

/** What copies and fills formulas (#887, D7, D9). */
export interface FormulaBlocks {
  /** Takes the formula of a cell, with its references as distances. */
  lift(place: FormulaPlace): LiftedContent;
  /** Reads what a block writes, with all of it in place: a reading for each entry. */
  readBlock(entries: readonly FormulaEntry[]): readonly FormulaReading[];
}

/** Where formulas are not calculated: what writes them finds only wrong ones (D2). */
export const NO_FORMULAS: FormulaBlocks = {
  lift: () => ({ lifted: null }),
  readBlock: (entries) => entries.map(() => REFUSED_READING),
};

/** Of a formula that no cell may get, and there is nothing to say. */
export const REFUSED_READING: FormulaReading = { stored: null, result: null, problem: null };

/** A formula that is being written in a field (#887, D15). */
export interface FormulaDraft {
  /** The text as people read it; empty in a cell without a formula. */
  readonly shown: string;
  /** Reads a text that starts with `=`. */
  read(text: string): FormulaReading;
  /**
   * What names a cell in place of a part of the text (D20); `null` when no value can come there, or
   * no formula can name the cell.
   */
  referenceTo(place: FormulaPlace, text: string, part: TextPart): string | null;
  /** The field is gone: the addresses are live again. */
  close(): void;
}
