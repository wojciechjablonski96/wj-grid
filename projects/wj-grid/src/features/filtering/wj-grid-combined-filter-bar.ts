import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  input,
  isDevMode,
  linkedSignal,
  untracked,
  viewChild,
} from '@angular/core';
import type { CombinedFilterPort } from '../../core/contracts/combined-filter-port';
import { combinedConditions } from '../../core/logic/combined-filter';
import type { WjGridCombinedFilter } from '../../core/model/wj-grid-combined-filter';
import { gridPortsOf } from '../../core/services/grid-ports';
import { combinedFilterText } from './combined-filter-text';
import { WjGridCombinedFilterDialog } from './wj-grid-combined-filter-dialog';

let nextBarId = 0;

/**
 * Filters the rows of a `wj-grid` by conditions on several columns, joined by "all" or "any" and
 * in groups (#787). A sibling of the grid, bound with a template reference:
 *
 * ```html
 * <wj-grid-combined-filter [for]="grid" />
 * <wj-grid #grid [rows]="members()" [columns]="columns" [(combinedFilter)]="filter" />
 * ```
 *
 * A bar with the filter that takes effect, in words; a button that opens the dialog where the
 * user writes it, on the `filterable` columns; and one that removes it. Both write the grid's own
 * `combinedFilter`. Place it wherever a saved state may bring such a filter back: nothing else in
 * the grid shows or removes it.
 */
@Component({
  selector: 'wj-grid-combined-filter',
  templateUrl: './wj-grid-combined-filter-bar.html',
  styleUrl: './wj-grid-combined-filter-bar.scss',
  imports: [WjGridCombinedFilterDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridCombinedFilterBar {
  /** The grid to filter: a template reference to a `wj-grid`. */
  readonly for = input.required<object>();
  /** The name of the bar, "Filter by several columns" by default: a page with two grids names each. */
  readonly label = input<string>();

  /** The grid's port; `undefined` when `for` is not a grid, and nothing is then drawn. @internal */
  protected readonly port = computed(() => gridPortsOf(this.for())?.combinedFilter);
  /** Closed again when the bar turns to another grid. @internal */
  protected readonly isOpen = linkedSignal<CombinedFilterPort | undefined, boolean>({
    source: this.port,
    computation: () => false,
  });
  private readonly opener = viewChild<ElementRef<HTMLButtonElement>>('opener');
  private wasOpen = false;

  private readonly conditionCount = computed(() => countOf(this.port()?.filter()));
  /** @internal */
  protected readonly hasCondition = computed(() => this.conditionCount() > 0);
  /** Nothing to do without a column to choose, unless there is a filter to read. @internal */
  protected readonly isDrawn = computed(
    () =>
      this.isOpen() ||
      this.hasCondition() ||
      !!this.port()
        ?.columns()
        .some(({ isFilterable }) => isFilterable),
  );
  /** What takes effect, in words. @internal */
  protected readonly words = computed(() => {
    const port = this.port();
    const effective = port?.effective();
    if (!port || !effective) {
      return null;
    }
    return combinedFilterText(effective, port.columns(), port.intl.locale(), port.intl.texts());
  });
  /** How many conditions of the model have no effect. @internal */
  protected readonly withoutEffect = computed(
    () => this.conditionCount() - countOf(this.port()?.effective()),
  );

  /** @internal */
  protected readonly idPrefix = `wj-grid-combined-filter-${nextBarId++}`;
  /** @internal */
  protected readonly wordsId = `${this.idPrefix}-words`;
  /** @internal */
  protected readonly withoutEffectId = `${this.idPrefix}-without-effect`;
  /** What the button that opens the dialog is described by. @internal */
  protected readonly descriptionIds = computed(() => {
    const ids = [
      ...(this.words() === null ? [] : [this.wordsId]),
      ...(this.withoutEffect() > 0 ? [this.withoutEffectId] : []),
    ];
    return ids.length > 0 ? ids.join(' ') : null;
  });

  constructor() {
    effect(() => {
      if (isDevMode() && !this.port()) {
        console.warn(
          'wj-grid-combined-filter: `for` is not a wj-grid; bind it with a template reference.',
        );
      }
    });
    effect((onCleanup) => {
      const port = this.port();
      if (port && this.isOpen()) {
        onCleanup(untracked(() => port.dialogOpens()));
      }
    });
    afterRenderEffect(() => this.returnFocus(this.isOpen()));
  }

  /** @internal */
  protected remove(port: CombinedFilterPort): void {
    port.apply(null);
    // The button that removes goes away with the filter.
    this.opener()?.nativeElement.focus();
  }

  /** After the dialog closed, whatever the way, focus goes to the button that opened it. */
  private returnFocus(isOpen: boolean): void {
    if (this.wasOpen && !isOpen) {
      this.opener()?.nativeElement.focus();
    }
    this.wasOpen = isOpen;
  }
}

function countOf(filter: WjGridCombinedFilter | null | undefined): number {
  return filter ? combinedConditions(filter).length : 0;
}
