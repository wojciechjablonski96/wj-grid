import {
  ChangeDetectionStrategy,
  Component,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  computed,
  inject,
  input,
  isDevMode,
  model,
  signal,
} from '@angular/core';

import type { BoundPager, PagerPort } from '../../core/contracts/pager-port';
import { WjGridIntl } from '../../core/i18n/wj-grid-intl';
import type { WjGridPaginatorMode } from '../../core/model/wj-grid-paginator-mode';
import { pagerPortOf } from '../../core/services/pager-registry';
import {
  DEFAULT_PAGE_SIZE,
  effectivePageSize,
  offeredPageSizes,
  pageCount,
  pageIndexAfterSizeChange,
  pageRange,
  shownPageIndex,
} from './pager-math';

/**
 * Pages the rows of a `wj-grid` (#269). A sibling of the grid, bound with a template reference:
 *
 * ```html
 * <wj-grid #grid [rows]="members()" [columns]="columns" rowId="id" growWithRows />
 * <wj-grid-paginator [for]="grid" [(pageIndex)]="page" [(pageSize)]="size" />
 * ```
 *
 * The grid cuts its sorted rows to the page, so sorting sorts every row. A user sort (a header
 * click, its keys or its menu) shows the first page; a sort the app writes keeps the page. One
 * paginator per grid: a second one is refused with a dev warning and does nothing.
 */
@Component({
  selector: 'wj-grid-paginator',
  templateUrl: './wj-grid-paginator.html',
  styleUrl: './wj-grid-paginator.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridPaginator implements OnChanges, OnDestroy {
  /** The grid to page: a template reference to a `wj-grid`. */
  readonly for = input.required<object>();
  /** How the rows are paged. */
  readonly mode = input<WjGridPaginatorMode>('pages');
  /**
   * The requested page, 0-based. The grid shows it clamped to the last page, so after the rows
   * shrink the value is kept until the next user action and the page comes back with the rows.
   */
  readonly pageIndex = model(0);
  /** Rows per page; a value that is not a whole number of at least 1 counts as 25. */
  readonly pageSize = model(DEFAULT_PAGE_SIZE);
  /** The sizes the page size `select` offers; it shows with two or more. */
  readonly pageSizeOptions = input<readonly number[]>([10, 25, 50, 100]);

  /** The bound grid's port; `null` when `for` is not a grid or the grid refused this paginator. */
  private readonly port = signal<PagerPort | null>(null);
  private unbind: (() => void) | null = null;
  private readonly appIntl = inject(WjGridIntl);

  private readonly intl = computed(() => this.port()?.intl ?? this.appIntl);
  /** The bound grid's texts, else the app's. */
  protected readonly texts = computed(() => this.intl().texts());
  private readonly numberFormat = computed(() => new Intl.NumberFormat(this.intl().locale()));
  /** The grid's element id, for `aria-controls`. */
  protected readonly gridElementId = computed(() => this.port()?.gridElementId ?? null);

  private readonly rowCount = computed(() => this.port()?.rowCount() ?? 0);
  private readonly size = computed(() => effectivePageSize(this.pageSize()));
  private readonly lastIndex = computed(() => pageCount(this.rowCount(), this.size()) - 1);
  private readonly shownIndex = computed(() =>
    shownPageIndex(this.pageIndex(), this.lastIndex() + 1),
  );
  private readonly range = computed(() =>
    pageRange(this.shownIndex(), this.size(), this.rowCount()),
  );

  /** Whether the first page is shown: first and previous are `aria-disabled` (D6). */
  protected readonly atFirst = computed(() => this.shownIndex() === 0);
  /** Whether the last page is shown: next and last are `aria-disabled` (D6). */
  protected readonly atLast = computed(() => this.shownIndex() === this.lastIndex());

  /** The size the `select` shows: the effective page size. */
  protected readonly selectedSize = this.size;
  /** The sizes the `select` offers, with their labels in the grid's locale. */
  protected readonly sizes = computed(() =>
    offeredPageSizes(this.pageSizeOptions(), this.size()).map((value) => ({
      value,
      label: this.numberFormat().format(value),
    })),
  );

  /** "26–50 of 312". */
  protected readonly rangeText = computed(() => this.texts().pageRange(...this.rangeNumbers()));

  private readonly boundPager: BoundPager = {
    range: this.range,
    viewChangedByUser: () => this.pageIndex.set(0),
  };

  /** Binds when `for` changes; warns of an invalid `pageSize`. */
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['for']) {
      this.bindTo(this.for());
    }
    if (changes['pageSize']) {
      this.warnOfInvalidSize(this.pageSize());
    }
  }

  /** Unbinds: the grid shows all its rows again. */
  ngOnDestroy(): void {
    this.unbind?.();
  }

  /** Shows the first page. */
  protected first(): void {
    if (!this.atFirst()) this.show(0);
  }

  /** Shows the previous page. */
  protected previous(): void {
    if (!this.atFirst()) this.show(this.shownIndex() - 1);
  }

  /** Shows the next page. */
  protected next(): void {
    if (!this.atLast()) this.show(this.shownIndex() + 1);
  }

  /** Shows the last page. */
  protected last(): void {
    if (!this.atLast()) this.show(this.lastIndex());
  }

  /** The `select`'s choice: the page that holds the first row shown (D11). */
  protected changeSize(value: string): void {
    const size = Number(value);
    const index = pageIndexAfterSizeChange(this.range().start, size);
    this.pageSize.set(size);
    this.show(index);
  }

  /** Binds to the grid's port, unbinding the previous grid (§ 1). */
  private bindTo(grid: object): void {
    this.unbind?.();
    const port = pagerPortOf(grid);
    if (!port && isDevMode()) {
      console.warn('wj-grid-paginator: `for` is not a wj-grid; bind it with a template reference.');
    }
    this.unbind = port?.bind(this.boundPager) ?? null;
    this.port.set(this.unbind ? (port ?? null) : null);
  }

  private warnOfInvalidSize(size: number): void {
    if (isDevMode() && !(Math.floor(size) >= 1)) {
      console.warn(
        `wj-grid-paginator: pageSize ${size} is not a whole number of at least 1; ` +
          `${DEFAULT_PAGE_SIZE} rows per page are shown.`,
      );
    }
  }

  /** Shows a page from the top and announces it (D7, D9); focus stays on the control (D10). */
  private show(index: number): void {
    const port = this.port();
    if (!port) return;
    this.pageIndex.set(index);
    port.showStart();
    port.announce(this.texts().pageRangeSpoken(...this.rangeNumbers()));
  }

  /** The range, 1-based, and the row count: `[0, 0, 0]` with no rows. */
  private rangeNumbers(): [first: number, last: number, total: number] {
    const { start, end } = this.range();
    const total = this.rowCount();
    return [total === 0 ? 0 : start + 1, end, total];
  }
}
