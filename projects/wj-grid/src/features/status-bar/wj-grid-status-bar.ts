import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  isDevMode,
  linkedSignal,
  untracked,
} from '@angular/core';
import type { MarkedCells, StatusPort } from '../../core/contracts/status-port';
import { gridPortsOf } from '../../core/services/grid-ports';

/** From the last change of the marked cells to their numbers, in ms: a drag changes them often. */
const TOTALS_DELAY = 100;

/** The marked cells whose numbers are shown, and the grid they are of. */
interface ShownCells {
  readonly port: StatusPort | undefined;
  readonly cells: MarkedCells | null;
}

/**
 * Says how many rows a `wj-grid` has, how many are selected, and what its marked cells add up to
 * (#292). A sibling of the grid, bound with a template reference:
 *
 * ```html
 * <wj-grid #grid cellSelection [rows]="weeks()" [columns]="columns" />
 * <wj-grid-status-bar [for]="grid" />
 * ```
 *
 * It is not read out by itself: the grid says what a filter, a selection or a range changes, and
 * with this bar also the sum of the range.
 */
@Component({
  selector: 'wj-grid-status-bar',
  templateUrl: './wj-grid-status-bar.html',
  styleUrl: './wj-grid-status-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridStatusBar {
  /** The grid it is about: a template reference to a `wj-grid`. */
  readonly for = input.required<object>();
  /** The name of the bar, "Status of the grid" by default: a page with two grids names each. */
  readonly label = input<string>();

  /** The grid's port; `undefined` when `for` is not a grid, and nothing is then drawn. @internal */
  protected readonly port = computed(() => gridPortsOf(this.for())?.status);
  /** @internal */
  protected readonly texts = computed(() => this.port()?.intl.texts());

  /** The last cells, until others are marked for good; those of another grid, or none, go at once. */
  private readonly shown = linkedSignal<
    { readonly port: StatusPort | undefined; readonly isMarked: boolean },
    ShownCells
  >({
    source: () => ({ port: this.port(), isMarked: !!this.port()?.markedCells() }),
    computation: ({ port, isMarked }, previous) =>
      isMarked && previous && previous.value.port === port ? previous.value : { port, cells: null },
  });

  /** The numbers in words, in their order. @internal */
  protected readonly totals = computed<readonly string[]>(() => {
    const totals = this.shown().cells?.totals();
    const texts = this.texts();
    if (!totals || !texts) {
      return [];
    }
    const format = new Intl.NumberFormat(this.port()!.intl.locale());
    const { count, numbers } = totals;
    const inNumbers = numbers && [
      texts.statusSum(format.format(numbers.sum)),
      texts.statusAverage(format.format(numbers.average)),
      texts.statusMin(format.format(numbers.min)),
      texts.statusMax(format.format(numbers.max)),
    ];
    return [texts.statusCount(format.format(count)), ...(inNumbers ?? [])];
  });

  constructor() {
    effect((onCleanup) => {
      const port = this.port();
      if (port) {
        onCleanup(port.bind());
      } else if (isDevMode()) {
        console.warn(
          'wj-grid-status-bar: `for` is not a wj-grid; bind it with a template reference.',
        );
      }
    });
    effect((onCleanup) => {
      const cells = this.port()?.markedCells();
      if (cells) {
        const timer = setTimeout(() => this.show(cells), TOTALS_DELAY);
        onCleanup(() => clearTimeout(timer));
      }
    });
  }

  private show(cells: MarkedCells): void {
    this.shown.set({ port: untracked(this.port), cells });
  }
}
