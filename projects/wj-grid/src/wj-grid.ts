import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Signal,
  afterNextRender,
  booleanAttribute,
  computed,
  inject,
  input,
  isSignal,
  signal,
} from '@angular/core';

import { DEFAULT_MIN_WIDTH, WjGridResolvedColumn, resolveColumn } from './resolve-column';
import { visibleRange } from './visible-range';
import { WjGridColumn } from './wj-grid-column';
import { WjGridIntl } from './wj-grid-intl';

/** How much room a row takes: the row height is fixed per density. */
export type WjGridDensity = 'compact' | 'comfortable' | 'spacious';

/** A CSS class, or several, or nothing. */
export type WjGridClass = string | string[] | null | undefined;

/** Row heights in rem, the same for the header row. */
const ROW_HEIGHT: Record<WjGridDensity, number> = {
  compact: 2,
  comfortable: 2.5,
  spacious: 3.5,
};

/** Rows rendered above and below the viewport, so a fast scroll does not show blanks. */
const OVERSCAN = 6;

/**
 * The data grid. Rows have a fixed height and only the rows in view (plus a few) are in the DOM,
 * so the number of rows does not matter. The header stays at the top while the body scrolls;
 * the grid scrolls inside its own box, so give it a height.
 *
 * States are content slots: project an element with `wjGridEmpty`, `wjGridLoading` or
 * `wjGridError` and the grid shows it when it applies. All three are created with the grid, shown
 * or not. `rowClass` and `cellClass` add classes you style from global styles; striping and hover
 * use component styles of low weight, so a class selector there wins (docs/analysis/10-wj-grid.md).
 */
@Component({
  selector: 'wj-grid',
  imports: [NgTemplateOutlet],
  templateUrl: './wj-grid.html',
  styleUrl: './wj-grid.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.striped]': 'striped()',
    '(scroll)': 'onScroll()',
  },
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
  /** The row height. */
  readonly density = input<WjGridDensity>('comfortable');
  /** Alternate row backgrounds. */
  readonly striped = input(false, { transform: booleanAttribute });
  /** The rows are being loaded. Shows the `wjGridLoading` slot while there are no rows yet. */
  readonly loading = input(false, { transform: booleanAttribute });
  /** The load failed. Shows the `wjGridError` slot instead of the rows. */
  readonly error = input(false, { transform: booleanAttribute });
  /** CSS classes for a row, from the row and its index in the data. */
  readonly rowClass = input<(row: T, index: number) => WjGridClass>();
  /** CSS classes for a cell, from its value, its row and its column. */
  readonly cellClass = input<(value: unknown, row: T, column: WjGridColumn<T>) => WjGridClass>();

  private readonly intl = inject(WjGridIntl);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  private readonly scrollTop = signal(0);
  private readonly viewportHeight = signal(0);
  private readonly rootFontSize = signal(16);

  protected readonly resolved = computed(() =>
    this.columns().map((column) => resolveColumn(column, this.intl.locale(), this.intl.texts())),
  );

  protected readonly items = computed(() => {
    const rows = this.rows();
    return isSignal(rows) ? rows() : rows;
  });

  /** The row height in rem. */
  protected readonly rowHeight = computed(() => ROW_HEIGHT[this.density()]);

  /** What the body shows: the rows, or the slot of the state that replaces them. */
  protected readonly state = computed(() => {
    if (this.error()) {
      return 'error';
    }
    if (this.items().length > 0) {
      return 'rows';
    }
    return this.loading() ? 'loading' : 'empty';
  });

  // Equal by value, so a scroll that does not change the rows leaves the rendered cells alone.
  private readonly range = computed(
    () =>
      visibleRange(
        this.scrollTop(),
        this.viewportHeight(),
        this.rowHeight() * this.rootFontSize(),
        this.items().length,
        OVERSCAN,
      ),
    { equal: (a, b) => a.first === b.first && a.end === b.end },
  );

  /** The rows to render, with their index in the data. */
  protected readonly windowed = computed(() => {
    const { first, end } = this.range();
    return this.items()
      .slice(first, end)
      .map((row, i) => ({ row, index: first + i }));
  });

  /** The width below which the grid scrolls sideways, in rem: from the columns, not the content. */
  protected readonly tableMinWidth = computed(() =>
    this.columns().reduce((sum, c) => sum + (c.width ?? c.minWidth ?? DEFAULT_MIN_WIDTH), 0),
  );

  /** How far the window of rendered rows sits below the top of the body, in rem. */
  protected readonly windowTop = computed(() => this.range().first * this.rowHeight());

  constructor() {
    afterNextRender(() => {
      this.measure();
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(() => this.measure());
        observer.observe(this.host);
        // The header row is one row tall: it also resizes when the root font size changes.
        const header = this.host.querySelector('.header');
        if (header) {
          observer.observe(header);
        }
        this.destroyRef.onDestroy(() => observer.disconnect());
      }
    });
  }

  protected onScroll(): void {
    this.scrollTop.set(this.host.scrollTop);
    this.viewportHeight.set(this.host.clientHeight);
  }

  /** Reads the scroll position, the size of the box that scrolls and the root font size. */
  private measure(): void {
    this.onScroll();
    this.rootFontSize.set(
      parseFloat(getComputedStyle(this.host.ownerDocument.documentElement).fontSize) || 16,
    );
  }

  protected rowKey(row: T): unknown {
    return this.rowId()?.(row) ?? row;
  }

  protected classOfRow(row: T, index: number): WjGridClass {
    return this.rowClass()?.(row, index);
  }

  protected classOfCell(column: WjGridResolvedColumn<T>, row: T): WjGridClass {
    return this.cellClass()?.(column.value(row), row, column.source);
  }
}
