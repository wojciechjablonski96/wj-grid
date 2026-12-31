import {
  ChangeDetectionStrategy,
  Component,
  type OnChanges,
  type OnDestroy,
  type SimpleChanges,
  afterRenderEffect,
  computed,
  input,
  isDevMode,
  signal,
} from '@angular/core';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type {
  CalculatedColumns,
  CalculatedColumnsPort,
} from '../../core/contracts/calculated-columns-port';
import {
  WJ_GRID_CALCULATED_EN,
  type WjGridCalculatedTexts,
} from '../../core/i18n/calculated-texts';
import type { WjGridCalculatedColumn } from '../../core/model/wj-grid-calculated-column';
import { gridPortsOf } from '../../core/services/grid-ports';
import { calculatedColumns, repeatedIds } from './calculated-columns';

/**
 * Calculates the columns in the `calculatedColumns` of a `wj-grid` (#886). A sibling of the grid,
 * bound with a template reference:
 *
 * ```html
 * <wj-grid #grid [rows]="orders()" [columns]="columns" [(calculatedColumns)]="calculated" />
 * <wj-grid-calculated-columns [for]="grid" />
 * ```
 *
 * They come after the columns of the app, and people sort, filter, group, copy and export them as
 * the others. One that cannot be calculated has blank cells, and its header says why. With rows of
 * a server (`remote`) they are only shown, unless `column` says more. One for each grid: a second
 * one is refused with a dev warning.
 */
@Component({
  selector: 'wj-grid-calculated-columns',
  templateUrl: './wj-grid-calculated-columns.html',
  styleUrl: './wj-grid-calculated-columns.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridCalculatedColumns implements OnChanges, OnDestroy {
  /** The grid whose columns are calculated: a template reference to a `wj-grid`. */
  readonly for = input.required<object>();
  /**
   * Changes a calculated column: its width, its group, a currency as `format`, for example. It gets
   * the column and its entry in `calculatedColumns`, and gives the column to use. Without it the
   * column can do what at least one column of the app can: `sortable`, `filterable`, `groupable`,
   * `resizable`, `hideable`. Its `id`, `type` and `value` stay, and it is never `editable`; `format`
   * is not called for a blank cell. For the total of a sum or an average there is `aggregateFormat`.
   */
  readonly column = input<
    (column: WjGridColumn<unknown>, calculated: WjGridCalculatedColumn) => WjGridColumn<unknown>
  >((column) => column);
  /** The words, in English by default; `WJ_GRID_CALCULATED_IT` has the Italian ones. */
  readonly texts = input<WjGridCalculatedTexts>(WJ_GRID_CALCULATED_EN);

  private readonly port = signal<CalculatedColumnsPort | null>(null);
  /** What the grid asks. */
  private readonly calculated: CalculatedColumns = {
    columns: computed(() => {
      const port = this.port();
      return port ? calculatedColumns(port, { texts: this.texts(), change: this.column() }) : [];
    }),
  };
  /** Leaves the place of the grid free; `null` while there is none. */
  private unbind: (() => void) | null = null;
  /** The ids of the last warning, which comes once for the same ones. */
  private warnedIds = '';

  constructor() {
    if (isDevMode()) {
      // After a render: the inputs of the grid are there, also when it comes after this one.
      afterRenderEffect(() => this.warnOfRepeatedIds());
    }
  }

  /** Binds when `for` changes. */
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['for']) {
      this.leave();
      this.bindTo(this.for());
    }
  }

  /** Takes the columns out of the grid. */
  ngOnDestroy(): void {
    this.leave();
  }

  private bindTo(grid: object): void {
    const port = gridPortsOf(grid)?.calculatedColumns;
    this.unbind = port?.bind(this.calculated, () => this.leave()) ?? null;
    this.port.set(this.unbind && port ? port : null);
    if (!this.unbind && isDevMode()) {
      console.warn(
        port
          ? 'wj-grid-calculated-columns: a second one is bound to this grid and is ignored; bind one per grid.'
          : 'wj-grid-calculated-columns: `for` is not a wj-grid; bind it with a template reference.',
      );
    }
  }

  private leave(): void {
    this.unbind?.();
    this.unbind = null;
    this.port.set(null);
  }

  private warnOfRepeatedIds(): void {
    const port = this.port();
    const repeated = port ? repeatedIds(port.appColumns(), port.list()) : [];
    const ids = repeated.map((id) => `"${id}"`).join(', ');
    if (ids && ids !== this.warnedIds) {
      console.warn(
        `wj-grid-calculated-columns: ${ids} in "calculatedColumns" is the id of a column in ` +
          '"columns", and is left out.',
      );
    }
    this.warnedIds = ids;
  }
}
