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
import type { WjGridColumnFilter } from '../../core/model/wj-grid-filter';
import { conditionNames } from './condition-names';
import {
  type ConditionDraft,
  type DraftProblem,
  type FilterDraft,
  draftOf,
  emptyRow,
  isSameDraft,
  readDraft,
} from './filter-draft';
import { keyFormat } from './filter-text';
import type { FilterSubject } from './filter-dialog-state';
import {
  type CheckedKeys,
  areSameKeys,
  choicesOf,
  initialKeys,
  valueFilterOf,
  withNewKeys,
} from './value-draft';
import { WjGridConditionFields } from './wj-grid-condition-fields';
import { WjGridFilterValues } from './wj-grid-filter-values';

/** What the dialog edits: conditions, or a set of values; a filter is one or the other. */
type FilterKind = 'condition' | 'value';

/** What the dialog opens on: the kind of the filter, else the one that suits the type (D10). */
function kindOf({ filter, type, valuesFrom }: FilterSubject): FilterKind {
  if (valuesFrom === 'nowhere') {
    return 'condition';
  }
  if (filter) {
    return filter.values ? 'value' : 'condition';
  }
  return type === 'boolean' ? 'value' : 'condition';
}

/** The conditions a user can write; an app may have set more, all shown (#273, D8). */
const MOST_CONDITIONS = 2;

/**
 * The filter of one column: a modal dialog with its conditions, or the values to choose
 * from (#273, D6 to D11). The grid renders
 * it only while open and owns the write; the dialog reports the filter to apply. Not part of the
 * public API.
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
  protected readonly kinds = computed<readonly FilterKind[]>(() =>
    this.subject().valuesFrom === 'nowhere' ? ['condition'] : ['condition', 'value'],
  );
  protected readonly kind = linkedSignal<FilterKind>(() => kindOf(this.subject()));

  /**
   * The values as they were when first shown (D6): reading them reads every row. Those the app
   * gives are followed, as they may come later (#283, D10).
   */
  protected readonly choices = computed(() => {
    const { filter, type, valuesFrom } = this.subject();
    const read = () => {
      const textOfKey = keyFormat(type, this.locale(), this.texts());
      return choicesOf(this.distinctValues()(), filter, textOfKey);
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
      // The value or the search, else the operator that asks for none, else the kind: no values.
      this.focusFirst('.panel input', '.panel select', '.radio:checked');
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
    this.problem.set(null);
    this.needsValue.set(false);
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
    if (this.kind() === 'value') {
      this.applyValues();
    } else {
      this.applyConditions();
    }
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

  /** Applies the checked values; the same as at first is no change, also after a switch of kind. */
  private applyValues(): void {
    if (areSameKeys(this.checked(), this.checkedAtFirst())) {
      this.close();
      return;
    }
    // Only what is listed counts: a checked value may be gone from what the app gives.
    if (!this.choices().some(({ key }) => this.checked().has(key))) {
      this.needsValue.set(true);
      // A search that finds nothing leaves only its own field.
      this.afterRender(() => this.focusFirst('[aria-invalid=true]', '.panel input'));
      return;
    }
    this.applied.emit(valueFilterOf(this.choices(), this.checked()));
    this.close();
  }

  private applyConditions(): void {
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
    // No condition leaves a set of values as it is: "Remove filter" removes it.
    if (reading.filter || !this.subject().filter?.values) {
      this.applied.emit(reading.filter);
    }
    this.close();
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
