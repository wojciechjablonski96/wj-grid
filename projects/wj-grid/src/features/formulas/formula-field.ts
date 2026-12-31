import { type Signal, type TemplateRef, signal } from '@angular/core';
import type { EditorField } from '../../core/contracts/cell-editing-port';
import type { FormulaEditor, FormulaFieldStart } from '../../core/contracts/formula-editor';
import type { WjGridFormulaTexts } from '../../core/i18n/formula-texts';
import { isFormula } from '../../core/logic/formula-text';
import type { FormulaDraft } from '../../core/logic/formula-writing';

/** How long after the last key the line under the field follows. */
const CHECK_DELAY = 500;

/** The sign that starts a formula, and all of the text where there is none yet. */
const SIGN = '=';

/** What the line under the field says. */
export interface FormulaLine {
  readonly text: string;
  readonly isWrong: boolean;
}

const NO_LINE: FormulaLine = { text: '', isWrong: false };

/** What is drawn for the field. */
export type FormulaControl = Pick<EditorField, 'focus' | 'select'>;

/** What a field for formulas is made of. */
export interface FormulaFieldParts extends FormulaFieldStart {
  readonly draft: Pick<FormulaDraft, 'shown' | 'read'>;
  readonly template: TemplateRef<unknown>;
  readonly texts: Pick<WjGridFormulaTexts, 'result' | 'resultBlank'>;
  /** A result as the cell would show it. */
  textOf(result: unknown): string;
}

/** The text of a field for a formula, and the line under it (#887, D15). */
export class FormulaField implements FormulaEditor {
  readonly kind = 'formula';
  readonly start: string;
  readonly template: TemplateRef<unknown>;
  /** What the control has when it is drawn. */
  readonly firstText: string;
  readonly line: Signal<FormulaLine>;

  private readonly shownLine = signal(NO_LINE);
  private control: FormulaControl | null = null;
  /** `undefined` while typing opened the field and nothing is written yet. */
  private written: string | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly parts: FormulaFieldParts) {
    const { draft, isTyped, template } = parts;
    this.start = draft.shown || SIGN;
    this.template = template;
    this.firstText = isTyped ? '' : this.start;
    this.line = this.shownLine.asReadonly();
    if (!isTyped) {
      this.written = this.start;
      this.shownLine.set(this.firstLine());
    }
  }

  /** The control is drawn. */
  attach(control: FormulaControl): void {
    this.control = control;
  }

  focus(marksAll: boolean): void {
    // Typing goes on after the sign, where there is no formula yet.
    this.control?.focus(marksAll && this.start !== SIGN);
  }

  text(): string | undefined {
    return this.written;
  }

  select(start: number, end: number): void {
    this.control?.select(start, end);
  }

  /** The text changed: the line follows when the user pauses. */
  onInput(text: string): void {
    // A cancelled composition leaves nothing.
    if (text !== '' || this.written !== undefined) {
      // A formula has one line. One space for each break: the places of its parts stay.
      this.written = text.replaceAll('\n', ' ');
    }
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.shownLine.set(this.lineOf(this.written)), CHECK_DELAY);
  }

  explain(refusal: string): boolean {
    clearTimeout(this.timer);
    const { text, isWrong } = this.shownLine();
    this.shownLine.set({ text: refusal, isWrong: true });
    return !isWrong || text !== refusal;
  }

  end(): void {
    clearTimeout(this.timer);
  }

  /** The problem of the formula comes before what the app says of the cell. */
  private firstLine(): FormulaLine {
    const line = this.lineOf(this.start);
    const { error } = this.parts;
    return line.isWrong || error === null ? line : { text: error, isWrong: true };
  }

  private lineOf(text: string | undefined): FormulaLine {
    if (!isFormula(text) || text === SIGN) {
      return NO_LINE;
    }
    const { result, problem } = this.parts.draft.read(text);
    return problem
      ? { text: problem.text, isWrong: true }
      : { text: this.resultText(result), isWrong: false };
  }

  private resultText(result: unknown): string {
    const { texts, textOf } = this.parts;
    const text = result === null ? '' : textOf(result);
    return text === '' ? texts.resultBlank : texts.result(text);
  }
}
