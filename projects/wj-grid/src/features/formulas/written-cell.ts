import type { Signal, TemplateRef } from '@angular/core';
import type { WjGridIntl } from '../../core/angular/wj-grid-intl';
import type {
  FormulaCell,
  FormulaEditor,
  FormulaFieldStart,
  GivenValue,
  Refusal,
} from '../../core/contracts/formula-editor';
import type { WjGridFormulaTexts } from '../../core/i18n/formula-texts';
import { isFormula } from '../../core/logic/formula-text';
import type { FormulaDraft } from '../../core/logic/formula-writing';
import type { ResolvedColumn } from '../../core/logic/resolve-column';
import { whyUnread, writtenKind, writtenValue } from '../../core/logic/written-value';
import { FormulaField } from './formula-field';

/** What a cell is written with. */
export interface FormulaCellParts {
  readonly draft: FormulaDraft;
  /** The column as the grid shows it. */
  readonly column: ResolvedColumn<unknown>;
  readonly row: unknown;
  readonly intl: Pick<WjGridIntl, 'locale' | 'texts'>;
  readonly texts: Signal<WjGridFormulaTexts>;
  /** Draws the field. */
  readonly template: TemplateRef<unknown>;
}

/** A cell while a formula can be written in it (#887, D15). */
export class WrittenCell implements FormulaCell {
  private opened: FormulaField | null = null;

  constructor(private readonly parts: FormulaCellParts) {}

  outcome(text: string): GivenValue | Refusal {
    return isFormula(text) ? this.formulaOutcome(text) : this.valueOutcome(text);
  }

  field(start: FormulaFieldStart): FormulaEditor {
    const { draft, column, row, texts, template } = this.parts;
    const textOf = (result: unknown): string => column.textOf(result, row);
    this.opened = new FormulaField({ ...start, draft, template, texts: texts(), textOf });
    return this.opened;
  }

  close(): void {
    this.opened?.end();
    this.parts.draft.close();
  }

  private formulaOutcome(text: string): GivenValue | Refusal {
    const { stored, result, problem } = this.parts.draft.read(text);
    return stored === null
      ? { refusal: problem?.text ?? this.parts.intl.texts().notReadable, wrongPart: problem }
      : { value: stored, result };
  }

  private valueOutcome(text: string): GivenValue | Refusal {
    const { column, row, intl } = this.parts;
    const { source } = column;
    const texts = intl.texts();
    const value = writtenValue(column, row, text, { locale: intl.locale(), texts });
    return value === undefined
      ? { refusal: whyUnread(writtenKind(source), source, texts) }
      : { value, result: value };
  }
}
