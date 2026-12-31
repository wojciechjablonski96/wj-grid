import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import type { FieldEditor, FieldKind } from '../../core/logic/cell-editor';
import { hasFormulas, isFormula } from '../../core/logic/formula-text';
import {
  type FormulaDraft,
  type FormulaNote,
  type FormulaReading,
  REFUSED_READING,
} from '../../core/logic/formula-writing';
import type { ResolvedColumn } from '../../core/logic/resolve-column';
import { writtenKind, writtenValue } from '../../core/logic/written-value';
import type { FormulaField } from './formula-field';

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

/** What the user made of a cell: nothing new, a value, or one that cannot be kept. */
export type Outcome = 'same' | GivenValue | Refusal;

/** A field of the grid with a text, and the cell it is on. */
export interface WrittenField<T> {
  readonly editor: FieldEditor | FormulaField;
  /** Reads formulas; `null` where none can be written. */
  readonly formula: FormulaDraft | null;
  readonly column: ResolvedColumn<T>;
  readonly row: T;
}

interface Intl {
  readonly locale: string;
  readonly texts: WjGridTexts;
}

export function givenValue(value: unknown): GivenValue {
  return { value, result: value };
}

/** What the text of a field stands for; `null` is a text that the field cannot tell. */
export function fieldOutcome<T>(field: WrittenField<T>, text: string | null, intl: Intl): Outcome {
  if (isFormula(text) && hasFormulas(field.column.source)) {
    return formulaOutcome(field.formula?.read(text) ?? REFUSED_READING, intl.texts);
  }
  const value = text === null ? undefined : valueOf(field, text, intl);
  // The value of an option may be `undefined`.
  const isRead = value !== undefined || field.editor.kind === 'options';
  return isRead ? givenValue(value) : { refusal: whyUnread(field, intl.texts) };
}

function formulaOutcome({ stored, result, problem }: FormulaReading, texts: WjGridTexts): Outcome {
  return stored === null
    ? { refusal: problem?.text ?? texts.notReadable, wrongPart: problem }
    : { value: stored, result };
}

function valueOf<T>({ editor, column, row }: WrittenField<T>, text: string, intl: Intl): unknown {
  return editor.kind === 'formula' ? writtenValue(column, row, text, intl) : editor.read(text);
}

function whyUnread<T>({ editor, column }: WrittenField<T>, texts: WjGridTexts): string {
  const { source } = column;
  const kind: FieldKind = editor.kind === 'formula' ? writtenKind(source) : editor.kind;
  if (kind === 'date') {
    return texts.notADate;
  }
  return kind === 'number' && !source.parse ? texts.notANumber : texts.notReadable;
}
