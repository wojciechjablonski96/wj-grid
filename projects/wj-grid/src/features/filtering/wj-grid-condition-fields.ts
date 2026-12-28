import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  linkedSignal,
  output,
  viewChildren,
} from '@angular/core';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import type { WjGridColumnType } from '../../core/model/wj-grid-column-base';
import type { WjGridFilterOperator } from '../../core/model/wj-grid-filter';
import type { ConditionNames } from './condition-names';
import {
  type ConditionDraft,
  type DraftEnd,
  type DraftOperand,
  type DraftProblem,
  endsOf,
  operatorsOf,
} from './filter-draft';

const INPUT_TYPES = { text: 'text', number: 'number', date: 'date', boolean: 'text' } as const;

/**
 * The operator of one condition and the fields it needs (#787, D15), for the dialog of a column and
 * the one of the filter across columns. The dialogs own the draft; its controls lie in the flex box
 * of the parent. Not part of the public API.
 */
@Component({
  selector: 'wj-grid-condition-fields',
  templateUrl: './wj-grid-condition-fields.html',
  styleUrl: './wj-grid-condition-fields.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridConditionFields {
  readonly row = input.required<ConditionDraft>();
  readonly type = input.required<WjGridColumnType>();
  readonly texts = input.required<WjGridTexts>();
  readonly names = input.required<ConditionNames>();
  /** What stopped the last Apply, when it is in this row. */
  readonly problem = input.required<DraftProblem | null>();
  /** The id of the message of the problem. */
  readonly problemId = input.required<string>();

  /** The user wrote in a control: the row as it is now, or as it was for a half-typed value. */
  readonly changed = output<ConditionDraft>();

  private readonly fields = viewChildren<ElementRef<HTMLInputElement>>('field');

  /** The row after the last event: several may come before `row` follows. */
  protected readonly current = linkedSignal(() => this.row());

  protected readonly operators = computed(() => operatorsOf(this.type()));
  protected readonly inputType = computed(() => INPUT_TYPES[this.type()]);
  protected readonly ends = computed(() => endsOf(this.current().operator));

  /** The row with what the fields hold: a half-typed date sends no `input` event. */
  read(): ConditionDraft {
    const row = this.current();
    const read = this.fields().map(({ nativeElement: field }) => {
      const end = field.dataset['end'] as DraftEnd;
      return [end, operandIn(field, row[end])];
    });
    return { ...row, ...Object.fromEntries(read) };
  }

  protected operatorLabel(operator: WjGridFilterOperator | ''): string {
    const texts = this.texts();
    return operator === '' ? texts.filterAnyValue : texts.filterOperator(operator, this.type());
  }

  /** The visible label of a field of a range; a single field needs none next to its operator. */
  protected rangeLabel(end: DraftEnd): string | null {
    if (this.current().operator !== 'between') {
      return null;
    }
    return end === 'value' ? this.texts().filterFrom : this.texts().filterTo;
  }

  protected fieldName(end: DraftEnd): string {
    const single = this.current().operator === 'between' ? 'from' : 'value';
    return this.names()[end === 'to' ? 'to' : single];
  }

  protected setOperator(operator: string): void {
    this.change({ operator: operator as ConditionDraft['operator'] });
  }

  protected setOperand(end: DraftEnd, field: HTMLInputElement): void {
    // A half-typed number reads as empty: the draft keeps the last text that could be read.
    const isBad = field.validity.badInput;
    this.change(isBad ? {} : { [end]: { text: field.value, isBad } });
  }

  private change(change: Partial<ConditionDraft>): void {
    this.current.update((row) => ({ ...row, ...change }));
    this.changed.emit(this.current());
  }
}

function operandIn(field: HTMLInputElement, last: DraftOperand): DraftOperand {
  const isBad = field.validity.badInput;
  return { text: isBad ? last.text : field.value, isBad };
}
