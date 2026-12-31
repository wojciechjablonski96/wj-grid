import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import { isComposingKey } from '../../core/logic/key-modifiers';
import { isSameFilter } from '../../core/logic/same-filter';
import type { WjGridColumnType } from '../../core/model/wj-grid-column-base';
import type { WjGridColumnFilter } from '../../core/model/wj-grid-filter';
import {
  BOOLEAN_CHOICES,
  type BooleanChoice,
  isYearUnfinished,
  readSimple,
  simpleOperatorOf,
  simpleTextOf,
} from './simple-filter';

type FilterField = HTMLInputElement | HTMLSelectElement;

/** From the last change of a field to its filter (#273, D13). */
const APPLY_DELAY = 300;

/**
 * A cell of the filter row (#273, D12, D13): the control of the simplest filter of its column, a
 * button for a filter only the dialog shows, or nothing. The element is the cell itself. The grid
 * owns the write and the focus; the cell reports the filter to apply. Not part of the public API.
 */
@Component({
  selector: 'wj-grid-filter-cell',
  templateUrl: './wj-grid-filter-cell.html',
  styleUrl: './wj-grid-filter-cell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'gridcell',
    '[attr.data-wj-grid-filter]': 'columnId()',
    '[attr.data-wj-grid-problem]': 'problem()',
    '[attr.aria-readonly]': "filterable() ? 'false' : null",
    '[attr.aria-label]': 'cellName()',
    '[attr.aria-describedby]': 'describedBy()',
  },
})
export class WjGridFilterCell {
  readonly columnId = input.required<string>();
  readonly header = input.required<string>();
  readonly type = input.required<WjGridColumnType>();
  readonly filterable = input.required<boolean>();
  /** The column's filter that takes effect, or null, and the same in words. */
  readonly filter = input.required<WjGridColumnFilter | null>();
  readonly words = input.required<string | null>();
  /** How many times the user cleared every filter: each one empties the field. */
  readonly clears = input.required<number>();
  readonly fold = input.required<(text: string) => string>();
  readonly texts = input.required<WjGridTexts>();
  /** The id prefix of the cell's parts, unique per column and grid. */
  readonly idPrefix = input.required<string>();
  /** The id of the hint that says how to go in and out of the control. */
  readonly hintId = input.required<string>();

  /** The filter to set, or `null` to remove it; never emitted when nothing changed. */
  readonly applied = output<WjGridColumnFilter | null>();
  /** The button that shows a filter in words asks for the dialog. */
  readonly opened = output<void>();
  /** The value cannot be read, on Enter or on leaving: the message; `null` when it is over. */
  readonly problemChange = output<string | null>();

  private readonly field = viewChild<ElementRef<FilterField>>('field');

  /** What the control shows; null when only the dialog can show the filter. */
  protected readonly shownText = computed(() => simpleTextOf(this.filter(), this.type()));
  protected readonly operatorName = computed(() =>
    this.filterable()
      ? this.texts().filterOperator(simpleOperatorOf(this.type()), this.type())
      : null,
  );
  protected readonly cellName = computed(() => {
    const words = this.words();
    if (!this.filterable()) {
      return this.texts().filterNone(this.header());
    }
    return words === null
      ? this.texts().filterTitle(this.header())
      : this.texts().filterRowField(this.header(), words);
  });
  protected readonly choices = BOOLEAN_CHOICES;

  /** The message of a value that cannot be read, until it changes. */
  protected readonly problem = signal<string | null>(null);
  protected readonly problemId = computed(() => `${this.idPrefix()}-problem`);
  protected readonly describedBy = computed(() => {
    if (!this.filterable()) {
      return null;
    }
    return this.problem() ? `${this.problemId()} ${this.hintId()}` : this.hintId();
  });

  /** The browser writes something in a field without a value: a format, or "All" (#859, D3). */
  protected readonly isEmpty = computed(
    () => ['date', 'boolean'].includes(this.type()) && !this.shownText() && !this.problem(),
  );

  /** The last effective filter the field wrote or was given; any other comes from elsewhere. */
  private known: WjGridColumnFilter | null = null;
  /** Counts what the field wrote: the app may refuse it, and then no input changes. */
  private readonly writes = signal(0);
  private knownClears = 0;
  private knownField: FilterField | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    afterRenderEffect(() => {
      const field = this.field()?.nativeElement;
      const filter = this.filter();
      const clears = this.clears();
      this.writes();
      untracked(() => this.follow(field, filter, clears));
    });
    inject(DestroyRef).onDestroy(() => this.dropPending());
  }

  protected choiceText(choice: BooleanChoice): string {
    const { yes, no, filterBlank } = this.texts();
    return { true: yes, false: no, blank: filterBlank }[choice];
  }

  protected onChange(): void {
    this.dropPending();
    this.setProblem(null);
    const field = this.field()?.nativeElement;
    if (field && !(this.type() === 'date' && isYearUnfinished(field.value))) {
      this.applyLater();
    }
  }

  /** Enter applies at once, and is never the app's form's; while composing it is the keyboard's. */
  protected onEnter(event: Event): void {
    if (isComposingKey(event as KeyboardEvent)) {
      return;
    }
    event.preventDefault();
    this.dropPending();
    this.apply('tell');
  }

  /**
   * Leaving applies nothing at that moment, or the rows would move under the click that left. The
   * field is read again, as some changes of a date send no event.
   */
  protected onBlur(): void {
    const left = this.field()?.nativeElement;
    // A field that was removed was not left; that is known only after the removal.
    queueMicrotask(() => {
      if (!left?.isConnected || left !== this.field()?.nativeElement) {
        return;
      }
      const reading = this.read(left);
      this.setProblem(reading.problem ? this.messageOf(reading.problem.kind) : null);
      if (
        !reading.problem &&
        this.timer === undefined &&
        !isSameFilter(reading.filter, this.known)
      ) {
        this.applyLater();
      }
    });
  }

  /** Shows a filter written elsewhere; its own, coming back, leaves what is typed alone. */
  private follow(
    field: FilterField | undefined,
    filter: WjGridColumnFilter | null,
    clears: number,
  ): void {
    const isUnchanged =
      field === this.knownField && clears === this.knownClears && isSameFilter(filter, this.known);
    this.knownField = field;
    this.knownClears = clears;
    this.known = filter;
    if (isUnchanged) {
      return;
    }
    this.dropPending();
    this.setProblem(null);
    if (field) {
      field.value = this.shownText() ?? '';
    }
  }

  private applyLater(): void {
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.apply('wait');
    }, APPLY_DELAY);
  }

  private dropPending(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  /** Applies what the field asks; a value that cannot be read is told, or waited for. */
  private apply(onProblem: 'tell' | 'wait'): void {
    const field = this.field()?.nativeElement;
    if (!field) {
      return;
    }
    const reading = this.read(field);
    if (reading.problem) {
      if (onProblem === 'tell') {
        this.setProblem(this.messageOf(reading.problem.kind));
      }
    } else if (!isSameFilter(reading.filter, this.known)) {
      this.known = reading.filter;
      this.applied.emit(reading.filter);
      this.writes.update((count) => count + 1);
    }
  }

  private read(field: FilterField) {
    const operand = { text: field.value, isBad: field.validity.badInput };
    return readSimple(operand, this.type(), this.fold());
  }

  private messageOf(kind: 'missing' | 'invalid'): string {
    return kind === 'missing' ? this.texts().filterMissing : this.texts().filterInvalid;
  }

  private setProblem(message: string | null): void {
    if (message !== this.problem()) {
      this.problem.set(message);
      this.problemChange.emit(message);
    }
  }
}
