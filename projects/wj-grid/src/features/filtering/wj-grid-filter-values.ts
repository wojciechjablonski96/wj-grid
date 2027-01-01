import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  model,
  signal,
} from '@angular/core';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import { WjGridIcon } from '../../core/icon/wj-grid-icon';
import type { DistinctValue } from '../../core/logic/distinct-values';
import { type CheckedKeys, withKeys } from './value-draft';

/** The most values drawn at once; the search reaches the others. */
const MOST_DRAWN = 200;
/** From how many values there is a search field: fewer are read at a glance. */
const SEARCH_FROM = 10;

/**
 * The choice by value of the filter dialog (#273, D11): a search, Select all, and a checkbox per
 * value. It only changes which keys are checked; the dialog applies them.
 */
@Component({
  selector: 'wj-grid-filter-values',
  imports: [WjGridIcon],
  templateUrl: './wj-grid-filter-values.html',
  styleUrl: './wj-grid-filter-values.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridFilterValues {
  readonly choices = input.required<readonly DistinctValue[]>();
  readonly checked = model.required<CheckedKeys>();
  readonly fold = input.required<(text: string) => string>();
  readonly texts = input.required<WjGridTexts>();
  readonly locale = input.required<string>();
  /** The id of the message that no value is checked, while it shows. */
  readonly problemId = input<string | null>(null);

  protected readonly search = signal('');

  /** Once there it stays, also with fewer values: its text narrows them, and it may have the focus. */
  protected readonly hasSearch = linkedSignal<number, boolean>({
    source: () => this.choices().length,
    computation: (count, previous) => previous?.value === true || count >= SEARCH_FROM,
  });

  /** Each value with its text folded once, when a search begins, not at each letter of it. */
  private readonly folded = computed(() =>
    this.choices().map((choice) => ({ choice, text: this.fold()(this.textOf(choice)) })),
  );

  protected readonly isSearching = computed(() => this.fold()(this.search()) !== '');

  /** The values the search finds: what Select all and Only these act on, drawn or not. */
  protected readonly found = computed(() => {
    if (!this.isSearching()) {
      return this.choices();
    }
    const asked = this.fold()(this.search());
    return this.folded()
      .filter(({ text }) => text.includes(asked))
      .map(({ choice }) => choice);
  });

  protected readonly drawn = computed(() => this.found().slice(0, MOST_DRAWN));

  private readonly checkedCount = computed(() => {
    const checked = this.checked();
    return this.found().filter(({ key }) => checked.has(key)).length;
  });
  protected readonly areAllChecked = computed(
    () => this.found().length > 0 && this.checkedCount() === this.found().length,
  );
  protected readonly areSomeChecked = computed(
    () => this.checkedCount() > 0 && !this.areAllChecked(),
  );

  /** Read out while searching: the list changes away from the focus. */
  protected readonly foundText = computed(() =>
    this.isSearching() ? this.texts().filterValuesFound(this.found().length) : '',
  );

  private readonly numbers = computed(() => new Intl.NumberFormat(this.locale()));

  protected countText(count: number): string {
    return this.numbers().format(count);
  }

  protected textOf({ key, text }: DistinctValue): string {
    return key === null ? this.texts().filterBlank : text;
  }

  protected toggle(choice: DistinctValue, isChecked: boolean): void {
    this.checked.update((checked) => withKeys(checked, [choice], isChecked));
  }

  protected toggleAll(isChecked: boolean): void {
    this.checked.update((checked) => withKeys(checked, this.found(), isChecked));
  }

  protected checkOnlyFound(): void {
    this.checked.set(new Set(this.found().map(({ key }) => key)));
  }
}
