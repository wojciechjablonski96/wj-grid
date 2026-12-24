import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import type { WjGridColumnFilter, WjGridFilterOperator } from '../../core/model/wj-grid-filter';
import {
  type ConditionDraft,
  type DraftEnd,
  type DraftOperand,
  type DraftProblem,
  type FilterDraft,
  draftOf,
  emptyRow,
  endsOf,
  isSameDraft,
  operatorsOf,
  readDraft,
} from './filter-draft';
import type { FilterSubject } from './filter-dialog-state';

/** The conditions a user can write; an app may have set more, all shown (#273, D8). */
const MOST_CONDITIONS = 2;

const INPUT_TYPES = { text: 'text', number: 'number', date: 'date', boolean: 'text' } as const;

/**
 * The filter of one column: a modal dialog with its conditions (#273, D6 to D9). The grid renders
 * it only while open and owns the write; the dialog reports the filter to apply. Not part of the
 * public API.
 */
@Component({
  selector: 'wj-grid-filter-dialog',
  templateUrl: './wj-grid-filter-dialog.html',
  styleUrl: './wj-grid-filter-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridFilterDialog {
  readonly subject = input.required<FilterSubject>();
  /** The text folding of the grid's language: a text it leaves empty asks nothing. */
  readonly fold = input.required<(text: string) => string>();
  readonly texts = input.required<WjGridTexts>();
  /** The id prefix of the dialog's parts, unique per grid. */
  readonly idPrefix = input.required<string>();

  /** The filter to set, or `null` to remove it; never emitted when nothing changed. */
  readonly applied = output<WjGridColumnFilter | null>();
  /** The dialog closed, whatever the way; the grid returns focus. */
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly injector = inject(Injector);

  private readonly initial = computed(() => draftOf(this.subject().filter, this.subject().type));
  protected readonly draft = linkedSignal<FilterDraft>(() => this.initial());
  /** The field that stopped the last Apply, until a field changes. */
  protected readonly problem = signal<DraftProblem | null>(null);

  protected readonly operators = computed(() => operatorsOf(this.subject().type));
  protected readonly inputType = computed(() => INPUT_TYPES[this.subject().type]);
  protected readonly canAdd = computed(
    () => this.subject().type !== 'boolean' && this.draft().rows.length < MOST_CONDITIONS,
  );
  /** The set of values a condition would replace, in words; null for other filters. */
  protected readonly replacedSet = computed(() => {
    const { filter, words } = this.subject();
    return filter?.values ? this.texts().filterReplacesValues(words ?? '') : null;
  });

  protected readonly titleId = computed(() => `${this.idPrefix()}-filter-title`);
  protected readonly noteId = computed(() => `${this.idPrefix()}-filter-note`);
  protected readonly problemId = computed(() => `${this.idPrefix()}-filter-problem`);

  protected readonly endsOf = endsOf;

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      // The value, else the operator that asks for none.
      this.focusFirst('input', '.condition select');
    });
  }

  /** Closes the dialog; `closed` follows. */
  close(): void {
    const dialog = this.dialog().nativeElement;
    if (dialog.open) {
      dialog.close();
    } else {
      // Its column went before the first render showed it.
      this.closed.emit();
    }
  }

  protected operatorLabel(operator: WjGridFilterOperator | ''): string {
    const texts = this.texts();
    return operator === ''
      ? texts.filterAnyValue
      : texts.filterOperator(operator, this.subject().type);
  }

  /** The visible label of a field of a range; a single field needs none next to its operator. */
  protected rangeLabel(row: ConditionDraft, end: DraftEnd): string | null {
    if (row.operator !== 'between') {
      return null;
    }
    return end === 'value' ? this.texts().filterFrom : this.texts().filterTo;
  }

  protected fieldName(row: ConditionDraft, index: number, end: DraftEnd): string {
    const single = row.operator === 'between' ? 'from' : 'value';
    return this.texts().filterField(index + 1, end === 'to' ? 'to' : single);
  }

  protected isProblem(row: ConditionDraft, end: DraftEnd): boolean {
    const problem = this.problem();
    return problem?.key === row.key && problem.end === end;
  }

  protected setOperator(row: ConditionDraft, operator: string): void {
    this.changeRow(row, { operator: operator as ConditionDraft['operator'] });
  }

  protected setOperand(row: ConditionDraft, end: DraftEnd, field: HTMLInputElement): void {
    this.problem.set(null);
    // A half-typed number reads as empty: the draft keeps the last text that could be read.
    if (!field.validity.badInput) {
      this.changeRow(row, { [end]: { text: field.value, isBad: false } });
    }
  }

  protected setJoin(join: string): void {
    this.draft.update((draft) => ({ ...draft, join: join === 'or' ? 'or' : 'and' }));
  }

  protected addCondition(): void {
    const key = Math.max(...this.draft().rows.map((row) => row.key)) + 1;
    const row = emptyRow(key, this.subject().type);
    this.draft.update((draft) => ({ ...draft, rows: [...draft.rows, row] }));
    this.focusRow(key);
  }

  protected removeCondition(index: number): void {
    const rows = this.draft().rows.filter((_, at) => at !== index);
    this.problem.set(null);
    this.draft.update((draft) => ({ ...draft, rows }));
    this.focusRow(rows[Math.max(index - 1, 0)].key);
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    // The app may have the grid in a form of its own, which is not submitted.
    event.stopPropagation();
    this.readFields();
    if (isSameDraft(this.draft(), this.initial())) {
      this.close();
      return;
    }
    const reading = readDraft(this.draft(), this.subject().type, this.fold());
    if (reading.problem) {
      this.showProblem(reading.problem);
      return;
    }
    // A set stays until a condition replaces it: the dialog cannot show it yet.
    if (reading.filter || !this.subject().filter?.values) {
      this.applied.emit(reading.filter);
    }
    this.close();
  }

  protected remove(): void {
    this.applied.emit(null);
    this.close();
  }

  /** Escape closes the dialog (natively); kept from an app's own Escape around the grid. */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.stopPropagation();
    }
  }

  /** Reads the fields as they are: a half-typed date sends no `input` event. */
  private readFields(): void {
    const dialog = this.dialog().nativeElement;
    const read = (row: ConditionDraft, end: DraftEnd): DraftOperand => {
      const selector = `[data-row="${row.key}"] [data-end=${end}]`;
      const field = dialog.querySelector<HTMLInputElement>(selector);
      if (!field) {
        return row[end];
      }
      const isBad = field.validity.badInput;
      return { text: isBad ? row[end].text : field.value, isBad };
    };
    this.draft.update((draft) => ({
      ...draft,
      rows: draft.rows.map((row) => ({ ...row, value: read(row, 'value'), to: read(row, 'to') })),
    }));
  }

  private changeRow(changed: ConditionDraft, change: Partial<ConditionDraft>): void {
    this.problem.set(null);
    this.draft.update((draft) => ({
      ...draft,
      rows: draft.rows.map((row) => (row.key === changed.key ? { ...row, ...change } : row)),
    }));
  }

  private showProblem(problem: DraftProblem): void {
    this.problem.set(problem);
    this.afterRender(() => this.focusFirst('[aria-invalid=true]'));
  }

  private focusRow(key: number): void {
    this.afterRender(() => this.focusFirst(`[data-row="${key}"] select`));
  }

  /** Focuses the first element of the first selector that has one. */
  private focusFirst(...selectors: readonly string[]): void {
    const dialog = this.dialog().nativeElement;
    for (const selector of selectors) {
      const element = dialog.querySelector<HTMLElement>(selector);
      if (element) {
        element.focus();
        return;
      }
    }
  }

  private afterRender(work: () => void): void {
    afterNextRender(work, { injector: this.injector });
  }
}
