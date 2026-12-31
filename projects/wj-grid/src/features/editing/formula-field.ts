import { type Signal, signal } from '@angular/core';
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

/** What a field for formulas is made of. */
export interface FormulaFieldParts {
  readonly draft: FormulaDraft;
  /** What the app says is wrong with the cell as it is. */
  readonly error: string | null;
  /** The field starts empty, for the character that opened it. */
  readonly isTyped: boolean;
  readonly texts: Pick<WjGridFormulaTexts, 'result' | 'resultBlank'>;
  /** A result as the cell would show it. */
  textOf(result: unknown): string;
}

/** The field for a formula, and the line under it (#887, D15). `CellEditing` makes and ends it. */
export class FormulaField {
  readonly kind = 'formula';
  /** What the field starts with. */
  readonly start: string;
  readonly line: Signal<FormulaLine>;

  private readonly shownLine = signal(NO_LINE);
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly parts: FormulaFieldParts) {
    this.start = parts.draft.shown || SIGN;
    this.line = this.shownLine.asReadonly();
    if (!parts.isTyped) {
      this.shownLine.set(this.firstLine());
    }
  }

  /** The text changed: the line follows when the user pauses. */
  onInput(text: string): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.shownLine.set(this.lineOf(text)), CHECK_DELAY);
  }

  /** Shows why the text is refused; whether the line did not say it already. */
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

  private lineOf(text: string): FormulaLine {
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
