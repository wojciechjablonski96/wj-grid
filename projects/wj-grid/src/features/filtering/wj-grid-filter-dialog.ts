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
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import { WjGridIcon } from '../../core/icon/wj-grid-icon';
import type { DistinctValue } from '../../core/logic/distinct-values';
import { keyFormat } from '../../core/logic/filter-text';
import type { WjGridColumnFilter } from '../../core/model/wj-grid-filter';
import { conditionNames } from './condition-names';
import {
  type FilterAnswer,
  type FilterKind,
  type FilterQuestion,
  answerOf,
  kindOf,
  kindsOf,
} from './filter-answer';
import {
  type ConditionDraft,
  type DraftProblem,
  type FilterDraft,
  draftOf,
  emptyRow,
} from './filter-draft';
import type { FilterSubject } from './filter-dialog-state';
import { type CheckedKeys, choicesOf, initialKeys, withNewKeys } from './value-draft';
import { WjGridConditionFields } from './wj-grid-condition-fields';
import { WjGridFilterValues } from './wj-grid-filter-values';

/** The conditions a user can write; an app may have set more, all shown (#273, D8). */
const MOST_CONDITIONS = 2;

/**
 * The filter of one column: a modal dialog with its conditions, the values to choose from, or
 * both (#273, D6 to D11; #884, D5). The grid renders it only while open and owns the write; the
 * dialog reports the filter to apply. Not part of the public API.
 */
@Component({
  selector: 'wj-grid-filter-dialog',
  templateUrl: './wj-grid-filter-dialog.html',
  styleUrl: './wj-grid-filter-dialog.scss',
  imports: [WjGridConditionFields, WjGridFilterValues, WjGridIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridFilterDialog {
  readonly subject = input.required<FilterSubject>();
  /** The values of the column in all the rows; called only to show them. */
  readonly distinctValues = input.required<() => readonly DistinctValue[]>();
  /** The text folding of the grid's language: a text it leaves empty asks nothing. */
  readonly fold = input.required<(text: string) => string>();
  readonly texts = input.required<WjGridTexts>();
  readonly locale = input.required<string>();
  /** The id prefix of the dialog's parts, unique per grid. */
  readonly idPrefix = input.required<string>();

  /** The filter to set, or `null` to remove it; never emitted when nothing changed. */
  readonly applied = output<WjGridColumnFilter | null>();
  /** The dialog closed, whatever the way; the grid returns focus. */
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly conditionFields = viewChildren(WjGridConditionFields);
  private readonly injector = inject(Injector);

  private readonly initial = computed(() => draftOf(this.subject().filter, this.subject().type));
  protected readonly draft = linkedSignal<FilterDraft>(() => this.initial());
  /** The field that stopped the last Apply, until a field changes. */
  protected readonly problem = signal<DraftProblem | null>(null);

  /** The names of the controls of each row, by its place. */
  protected readonly names = computed(() =>
    this.draft().rows.map((_, index) =>
      conditionNames((control) => this.texts().filterField(index + 1, control)),
    ),
  );
  protected readonly canAdd = computed(
    () => this.subject().type !== 'boolean' && this.draft().rows.length < MOST_CONDITIONS,
  );
  protected readonly kinds = computed<readonly FilterKind[]>(() => kindsOf(this.subject()));
  protected readonly kindLabels = computed<Readonly<Record<FilterKind, string>>>(() => ({
    condition: this.texts().filterByCondition,
    value: this.texts().filterByValue,
    both: this.texts().filterByBoth,
  }));
  protected readonly kind = linkedSignal<FilterKind>(() => kindOf(this.subject()));
  protected readonly hasConditions = computed(() => this.kind() !== 'value');
  protected readonly hasList = computed(() => this.kind() !== 'condition');

  /**
   * The values as they were when first shown (D6): reading them reads every row. Those the app
   * gives are followed, as they may come later (#283, D10).
   */
  protected readonly choices = computed(() => {
    const { filter, type, valuesFrom } = this.subject();
    const read = () => {
      // Without a list nobody says how many rows have a value.
      const countOfGone = valuesFrom === 'nowhere' ? null : 0;
      const textOfKey = keyFormat(type, this.locale(), this.texts());
      return choicesOf(this.distinctValues()(), filter, textOfKey, countOfGone);
    };
    return valuesFrom === 'given' ? read() : untracked(read);
  });
  private readonly checkedAtFirst = computed(() =>
    initialKeys(this.choices(), this.subject().filter),
  );
  /** Every key checked at first since the dialog opened: values may go and come back (#747). */
  private readonly seenKeys = linkedSignal<CheckedKeys, CheckedKeys>({
    source: () => this.checkedAtFirst(),
    computation: (first, previous) => new Set([...(previous?.value ?? []), ...first]),
  });
  /** What the user checked, and unchecked, stays when more values come. */
  protected readonly checked = linkedSignal<CheckedKeys, CheckedKeys>({
    source: () => this.seenKeys(),
    computation: (seen, previous) =>
      previous ? withNewKeys(previous.value, seen, previous.source) : seen,
  });
  /** Apply found no value checked, until one is. */
  protected readonly needsValue = signal(false);

  protected readonly titleId = computed(() => `${this.idPrefix()}-filter-title`);
  protected readonly kindName = computed(() => `${this.idPrefix()}-filter-kind`);
  protected readonly problemId = computed(() => `${this.idPrefix()}-filter-problem`);

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      // The value, else the operator that asks for none; the search, else the kind: no values.
      this.focusFirst('.conditions input', '.conditions select', '.values input', '.radio:checked');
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

  protected setKind(kind: FilterKind): void {
    this.readFields();
    this.clearMessages();
    this.kind.set(kind);
  }

  protected setChecked(checked: CheckedKeys): void {
    this.needsValue.set(false);
    this.checked.set(checked);
  }

  protected changeRow(changed: ConditionDraft): void {
    this.problem.set(null);
    this.replaceRows([changed]);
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
    this.clearMessages();
    this.follow(answerOf(this.question()));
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

  /** What the shown halves hold; the values are read only when they are shown. */
  private question(): FilterQuestion {
    const { filter: inForce, type } = this.subject();
    return {
      inForce,
      type,
      fold: this.fold(),
      conditions: this.hasConditions() ? { draft: this.draft(), first: this.initial() } : null,
      list: this.hasList()
        ? { choices: this.choices(), checked: this.checked(), first: this.seenKeys() }
        : null,
    };
  }

  private follow(answer: FilterAnswer | null): void {
    if (answer && 'conditionProblem' in answer) {
      this.showProblem(answer.conditionProblem);
      return;
    }
    if (answer && 'needsValue' in answer) {
      this.showNeedsValue();
      return;
    }
    if (answer) {
      this.applied.emit(answer.filter);
    }
    this.close();
  }

  private clearMessages(): void {
    this.problem.set(null);
    this.needsValue.set(false);
  }

  private readFields(): void {
    this.replaceRows(this.conditionFields().map((fields) => fields.read()));
  }

  /** Puts each row in the place of the one with its key; the others stay. */
  private replaceRows(rows: readonly ConditionDraft[]): void {
    const byKey = new Map(rows.map((row) => [row.key, row]));
    this.draft.update((draft) => ({
      ...draft,
      rows: draft.rows.map((row) => byKey.get(row.key) ?? row),
    }));
  }

  private showProblem(problem: DraftProblem): void {
    this.problem.set(problem);
    this.afterRender(() => this.focusFirst('[aria-invalid=true]'));
  }

  private showNeedsValue(): void {
    this.needsValue.set(true);
    // A search that finds nothing leaves only its own field, and values that went not even that.
    this.afterRender(() =>
      this.focusFirst('[aria-invalid=true]', '.values input', '.radio:checked'),
    );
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
