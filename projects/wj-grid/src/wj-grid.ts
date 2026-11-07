import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  Signal,
  computed,
  inject,
  input,
  isSignal,
} from '@angular/core';

import { resolveColumn } from './resolve-column';
import { WjGridColumn } from './wj-grid-column';

/**
 * The data grid. For now it lays the model out plainly; virtual scrolling, states and the ARIA
 * grid behaviour arrive with the next phase 1 issues (docs/analysis/10-wj-grid.md).
 */
@Component({
  selector: 'wj-grid',
  imports: [NgTemplateOutlet],
  templateUrl: './wj-grid.html',
  styleUrl: './wj-grid.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGrid<T = unknown> {
  /** The columns, in display order. */
  readonly columns = input.required<readonly WjGridColumn<T>[]>();
  /** The rows: an array, or a signal of one. */
  readonly rows = input.required<readonly T[] | Signal<readonly T[]>>();
  /**
   * The identity of a row, stable across updates, so a row keeps its focus and its place when the
   * data is replaced. Without it a row is identified by the object itself.
   */
  readonly rowId = input<(row: T) => string | number>();

  private readonly locale = inject(LOCALE_ID);

  protected readonly resolved = computed(() =>
    this.columns().map((column) => resolveColumn(column, this.locale)),
  );

  protected readonly items = computed(() => {
    const rows = this.rows();
    return isSignal(rows) ? rows() : rows;
  });

  protected rowKey(row: T): unknown {
    return this.rowId()?.(row) ?? row;
  }
}
