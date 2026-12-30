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
import { WjGridIntl } from '../../core/angular/wj-grid-intl';
import { WjGridIcon } from '../../core/icon/wj-grid-icon';
import type { WjGridPaginatorMode } from '../../core/model/wj-grid-paginator-mode';
import { gridPortsOf } from '../../core/services/grid-ports';
import {
  DEFAULT_PAGE_SIZE,
  effectivePageSize,
  isPageSize,
  nextBatch,
  offeredPageSizes,
  pageCount,
  pageIndexAfterSizeChange,
  pageRange,
  requestedPage,
  shownPageIndex,
} from './pager-math';

/**
 * Pages the rows of a `wj-grid` (#269). A sibling of the grid, bound with a template reference:
 *
 * ```html
 * <wj-grid #grid [rows]="members()" [columns]="columns" [rowId]="idOf" growWithRows />
 * <wj-grid-paginator [for]="grid" [(pageIndex)]="page" [(pageSize)]="size" />
 * ```
 *
 * The grid cuts its sorted rows to the page, so sorting sorts every row. A user sort (a header
 * click, its keys or its menu) shows the first page; a sort the app writes keeps the page. In
 * `loadMore` mode the grid shows the first rows and one button adds the next batch; a sort keeps
 * the rows shown. One paginator per grid: a second one is refused with a dev warning and does
 * nothing.
 */
@Component({
  selector: 'wj-grid-paginator',
  imports: [WjGridIcon],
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
   * The requested page, 0-based; in `loadMore` mode, the batches shown minus one. The grid shows
   * it clamped to the last page, so after the rows shrink the value is kept until the next user
   * action and the page comes back with the rows.
   */
  readonly pageIndex = model(0);
  /**
   * Rows per page, or per batch in `loadMore` mode; outermost groups when a server groups the rows.
   * A value that is not a whole number of at least 1 counts as 25.
   */
  readonly pageSize = model(DEFAULT_PAGE_SIZE);
  /** The sizes the page size `select` offers in `pages` mode; it shows with two or more. */
  readonly pageSizeOptions = input<readonly number[]>([10, 25, 50, 100]);

  /** The bound grid's port; `null` when `for` is not a grid or the grid refused this paginator. */
  private readonly port = signal<PagerPort | null>(null);
  private unbind: (() => void) | null = null;
  private readonly appIntl = inject(WjGridIntl);

  private readonly intl = computed(() => this.port()?.intl ?? this.appIntl);
  /** The bound grid's texts, else the app's. @internal */
  protected readonly texts = computed(() => this.intl().texts());
  private readonly numberFormat = computed(() => new Intl.NumberFormat(this.intl().locale()));
  /** The grid's element id, for `aria-controls`. @internal */
  protected readonly gridElementId = computed(() => this.port()?.gridElementId ?? null);

  private readonly rowCount = computed(() => this.port()?.rowCount() ?? 0);
  /** The texts about its pages, of groups when a server groups the rows (#785). @internal */
  protected readonly pageTexts = computed(() => {
    const texts = this.texts();
    return this.port()?.hasGroupPages()
      ? {
          perPage: texts.groupsPerPage,
          rangeSpoken: texts.groupPageRangeSpoken,
          allShown: texts.allGroupsShown,
          shown: texts.groupsShown,
        }
      : {
          perPage: texts.rowsPerPage,
          rangeSpoken: texts.pageRangeSpoken,
          allShown: texts.allRowsShown,
          shown: texts.rowsShown,
        };
  });
  private readonly size = computed(() => effectivePageSize(this.pageSize()));
  private readonly lastIndex = computed(() => pageCount(this.rowCount(), this.size()) - 1);
  private readonly shownIndex = computed(() =>
    shownPageIndex(this.pageIndex(), this.lastIndex() + 1),
  );
  private readonly range = computed(() =>
    pageRange(this.mode(), this.shownIndex(), this.size(), this.rowCount()),
  );

  /** Whether the first page is shown: first and previous are `aria-disabled` (D6). @internal */
  protected readonly atFirst = computed(() => this.shownIndex() === 0);
  /** Whether the last page is shown: next and last are `aria-disabled` (D6). @internal */
  protected readonly atLast = computed(() => this.shownIndex() === this.lastIndex());

  /** The size the `select` shows: the effective page size. @internal */
  protected readonly selectedSize = this.size;
  /** The sizes the `select` offers, with their labels in the grid's locale. @internal */
  protected readonly sizes = computed(() =>
    offeredPageSizes(this.pageSizeOptions(), this.size()).map((value) => ({
      value,
      label: this.numberFormat().format(value),
    })),
  );

  /** "26–50 of 312". @internal */
  protected readonly rangeText = computed(() => this.texts().pageRange(...this.rangeNumbers()));

  /**
   * How many rows are shown in `loadMore` mode. A server may still owe the last ones (#283), and
   * the app adds and removes some by itself (#739).
   */
  private readonly shownEnd = computed(() => this.port()?.listedRows() ?? this.range().end);

  /** The rows the `loadMore` button adds; 0 when every row is shown. @internal */
  protected readonly nextBatchCount = computed(() =>
    nextBatch(this.shownEnd(), this.size(), this.rowCount()),
  );
  /** "50 of 312 rows shown", in `loadMore` mode. @internal */
  protected readonly shownText = computed(() =>
    this.pageTexts().shown(this.shownEnd(), this.rowCount()),
  );

  private readonly boundPager: BoundPager = {
    range: this.range,
    requested: computed(() => ({
      page: requestedPage(this.pageIndex()),
      size: this.size(),
      isList: this.mode() === 'loadMore',
    })),
    viewChangedByUser: () => {
      if (this.mode() === 'pages') this.pageIndex.set(0);
    },
    showFirst: () => this.pageIndex.set(0),
    showRow: (index) => this.showRow(index),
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

  /** Shows the first page. @internal */
  protected first(): void {
    if (!this.atFirst()) this.show(0);
  }

  /** Shows the previous page. @internal */
  protected previous(): void {
    if (!this.atFirst()) this.show(this.shownIndex() - 1);
  }

  /** Shows the next page. @internal */
  protected next(): void {
    if (!this.atLast()) this.show(this.shownIndex() + 1);
  }

  /** Shows the last page. @internal */
  protected last(): void {
    if (!this.atLast()) this.show(this.lastIndex());
  }

  /**
   * Shows the next batch in `loadMore` mode and announces the rows shown. Nothing scrolls: the
   * new rows appear below the ones read (D9); focus stays on the button (D10).
   *
   * @internal
   */
  protected more(): void {
    const port = this.port();
    if (!port || this.nextBatchCount() === 0) return;
    if (port.isUnanswered()) {
      port.askAgain();
    } else {
      // A list of a server never gets shorter by asking for more, also after rows went (#739).
      const isListed = port.listedRows() !== null;
      this.pageIndex.set((isListed ? requestedPage(this.pageIndex()) : this.shownIndex()) + 1);
    }
    port.announce(() => this.shownText());
  }

  /** The `select`'s choice: the page that holds the first row shown (D11). @internal */
  protected changeSize(value: string): void {
    const size = Number(value);
    const index = pageIndexAfterSizeChange(this.range().start, size);
    this.pageSize.set(size);
    this.show(index);
  }

  /** In `loadMore` mode a row out of the range is after its end: batches are only added. */
  private showRow(index: number): void {
    const { start, end } = this.range();
    if (index < start || index >= end) {
      this.pageIndex.set(pageIndexAfterSizeChange(index, this.size()));
    }
  }

  /** Binds to the grid's port, unbinding the previous grid (§ 1). */
  private bindTo(grid: object): void {
    this.unbind?.();
    const port = gridPortsOf(grid)?.pager;
    if (!port && isDevMode()) {
      console.warn('wj-grid-paginator: `for` is not a wj-grid; bind it with a template reference.');
    }
    this.unbind = port?.bind(this.boundPager) ?? null;
    this.port.set(this.unbind ? (port ?? null) : null);
  }

  private warnOfInvalidSize(size: number): void {
    if (isDevMode() && !isPageSize(Math.floor(size))) {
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
    port.announce(() => this.pageTexts().rangeSpoken(...this.rangeNumbers()));
  }

  /** The range, 1-based, and the row count: `[0, 0, 0]` with no rows. */
  private rangeNumbers(): [first: number, last: number, total: number] {
    const { start, end } = this.range();
    const total = this.rowCount();
    return [total === 0 ? 0 : start + 1, end, total];
  }
}
