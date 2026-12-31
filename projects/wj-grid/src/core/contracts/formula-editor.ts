import type { TemplateRef } from '@angular/core';
import type { FormulaNote } from '../logic/formula-writing';
import type { EditorField } from './cell-editing-port';

/** Why what the user gave cannot be kept. */
export interface Refusal {
  readonly refusal: string;
  /** Where the text is wrong, if a part of it is. */
  readonly wrongPart?: Pick<FormulaNote, 'start' | 'end'> | null;
}

/** What the cell gets, and what it shows then: the result of a formula, or the value itself. */
export interface GivenValue {
  readonly value: unknown;
  readonly result: unknown;
}

/** How a field for formulas starts. */
export interface FormulaFieldStart {
  /** It starts empty, for the character that opened it. */
  readonly isTyped: boolean;
  /** What the app says is wrong with the cell as it is. */
  readonly error: string | null;
}

/** The field for a formula (#887, D15). `wj-grid-formulas` draws it, so only its apps have its code. */
export interface FormulaEditor extends EditorField {
  readonly kind: 'formula';
  /** What the field starts with. */
  readonly start: string;
  /** Its context is the edited cell, with `rtl`. */
  readonly template: TemplateRef<unknown>;
  /** Shows why the text is refused; whether the field did not say it already. */
  explain(refusal: string): boolean;
}

/** A cell in which a formula can be written; the addresses stay as they are until it is closed. */
export interface FormulaCell {
  /** What a text puts in the cell: a formula if it starts with `=`, or else a value. */
  outcome(text: string): GivenValue | Refusal;
  /** The field for formulas; a field of the grid can be on the cell in its place. */
  field(start: FormulaFieldStart): FormulaEditor;
  close(): void;
}
