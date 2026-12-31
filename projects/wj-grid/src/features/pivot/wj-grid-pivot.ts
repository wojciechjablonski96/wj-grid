import {
  ChangeDetectionStrategy,
  Component,
  type OnChanges,
  type OnDestroy,
  type SimpleChanges,
  computed,
  effect,
  input,
  isDevMode,
  output,
  signal,
  untracked,
} from '@angular/core';
import type { PivotPort } from '../../core/contracts/pivot-port';
import { WJ_GRID_PIVOT_EN, type WjGridPivotTexts } from '../../core/i18n/pivot-texts';
import { gridPortsOf } from '../../core/services/grid-ports';
import { PivotColumns } from './pivot-columns';
import { pivotProblems } from './pivot-problems';

/** The place of a grid that this component has taken. */
interface BoundPivot {
  readonly port: PivotPort;
  readonly columns: PivotColumns;
  /** Leaves the place free. */
  readonly unbind: () => void;
}

/**
 * Shows the rows of a `wj-grid` as a pivot (#888): a row for each value of the columns in `groupBy`,
 * a column for each value of those in `pivot`, and a total where they meet. A sibling of the grid,
 * bound with a template reference:
 *
 * ```html
 * <wj-grid #grid [rows]="shifts()" [columns]="columns" [groupBy]="['ward']" [(pivot)]="pivot" />
 * <wj-grid-pivot [for]="grid" />
 * ```
 *
 * While the `pivot` of the grid is `null` it changes nothing. The filters choose the rows that are
 * counted. With rows of a server (`remote`) or in a tree there is no pivot. One for each grid: a
 * second one is refused with a dev warning.
 */
@Component({
  selector: 'wj-grid-pivot',
  templateUrl: './wj-grid-pivot.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridPivotPanel implements OnChanges, OnDestroy {
  /** The grid that is pivoted: a template reference to a `wj-grid`. */
  readonly for = input.required<object>();
  /** The words, in English by default; `WJ_GRID_PIVOT_IT` has the Italian ones. */
  readonly texts = input<WjGridPivotTexts>(WJ_GRID_PIVOT_EN);
  /**
   * The most columns that are made. Beyond them only the totals of the rows are shown, and
   * `tooManyColumns` says so.
   */
  readonly maxColumns = input(200);
  /** There would be this many columns, more than `maxColumns`. */
  readonly tooManyColumns = output<number>();

  private readonly bound = signal<BoundPivot | null>(null);
  /** How many columns there would be, when they are too many; else 0. */
  private readonly excess = computed(() => {
    const bound = this.bound();
    return bound?.port.isOn() ? bound.columns.excess() : 0;
  });

  constructor() {
    effect(() => {
      const count = this.excess();
      if (count > 0) {
        untracked(() => this.tellExcess(count));
      }
    });
    if (isDevMode()) {
      this.warnOfProblems();
    }
  }

  /** Binds when `for` changes. */
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['for']) {
      this.leave();
      this.bindTo(this.for());
    }
  }

  /** The grid shows its own columns again. */
  ngOnDestroy(): void {
    this.leave();
  }

  private bindTo(grid: object): void {
    const port = gridPortsOf(grid)?.pivot;
    const columns = port && new PivotColumns(port, this.texts, this.maxColumns);
    const unbind = columns && port.bind(columns, () => this.leave());
    if (unbind) {
      this.bound.set({ port, columns, unbind });
    } else if (isDevMode()) {
      console.warn(
        port
          ? 'wj-grid-pivot: a second one is bound to this grid and is ignored; bind one per grid.'
          : 'wj-grid-pivot: `for` is not a wj-grid; bind it with a template reference.',
      );
    }
  }

  /** Each once, as a problem comes back with each change of what it is read from. */
  private warnOfProblems(): void {
    const said = new Set<string>();
    effect(() => {
      const port = this.bound()?.port;
      for (const problem of port ? pivotProblems(port) : []) {
        if (!said.has(problem)) {
          said.add(problem);
          console.warn(`wj-grid-pivot: ${problem}`);
        }
      }
    });
  }

  private leave(): void {
    untracked(this.bound)?.unbind();
    this.bound.set(null);
  }

  private tellExcess(count: number): void {
    const text = this.texts().tooManyColumns(count, this.maxColumns());
    this.tooManyColumns.emit(count);
    this.bound()?.port.announcer.announceLater(() => text);
    if (isDevMode()) {
      console.warn(`wj-grid-pivot: ${text}`);
    }
  }
}
