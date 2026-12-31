import type {
  FormulaCell,
  FormulaEditor,
  GivenValue,
  Refusal,
} from '../../core/contracts/formula-editor';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import type { FieldEditor } from '../../core/logic/cell-editor';
import { hasFormulas, isFormula } from '../../core/logic/formula-text';
import { whyUnread } from '../../core/logic/written-value';
import type { WjGridColumnBase } from '../../core/model/wj-grid-column-base';

/** What the user made of a cell: nothing new, a value, or one that cannot be kept. */
export type Outcome = 'same' | GivenValue | Refusal;

/** A field with a text, and the cell it is on. */
export interface WrittenField<T> {
  readonly editor: FieldEditor | FormulaEditor;
  /** Reads formulas; `null` where none can be written. */
  readonly formula: FormulaCell | null;
  readonly source: WjGridColumnBase<T>;
}

export function givenValue(value: unknown): GivenValue {
  return { value, result: value };
}

/** What the text of a field stands for; `null` is a text that the field cannot tell. */
export function fieldOutcome<T>(
  { editor, formula, source }: WrittenField<T>,
  text: string | null,
  texts: WjGridTexts,
): Outcome {
  if (editor.kind === 'formula' || (isFormula(text) && hasFormulas(source))) {
    return formula?.outcome(text ?? '') ?? { refusal: texts.notReadable };
  }
  const value = text === null ? undefined : editor.read(text);
  // The value of an option may be `undefined`.
  const isRead = value !== undefined || editor.kind === 'options';
  return isRead ? givenValue(value) : { refusal: whyUnread(editor.kind, source, texts) };
}
