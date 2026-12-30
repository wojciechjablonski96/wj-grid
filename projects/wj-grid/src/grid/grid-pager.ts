import { Signal, computed, signal, untracked } from '@angular/core';
import type { BoundPager, PageRequest, PagerPort, RowRange } from '../core/contracts/pager-port';
import type { WjGridIntl } from '../core/angular/wj-grid-intl';
import type { GridAnnouncer } from '../core/services/grid-announcer';
import { warnOfSecondPager } from './dev-warnings';

/** What {@link GridPager} reads of the grid. */
export interface GridPagerInputs {
  /** The grid's host, its scroll container (#267). */
  readonly host: HTMLElement;
  readonly growWithRows: Signal<boolean>;
  /** `RowModel.rowCount`; a function, as the row model is built after the pager. */
  readonly rowCount: () => number;
  /** See `PagerPort` (#785). */
  readonly hasGroupPages: () => boolean;
  readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
  readonly announcer: Pick<GridAnnouncer, 'announce'>;
  /** The id of the element with `role="grid"`. */
  readonly gridElementId: string;
  /** The rows are a server's (#283). */
  readonly isRemote: () => boolean;
  /** See `PagerPort`, for these three (#283). */
  readonly listedRows: () => number | null;
  readonly isUnanswered: () => boolean;
  readonly askAgain: () => void;
  /**
   * Runs `act` when the rows asked for are there: at once without a server (#283), never when
   * another source came meanwhile (#776).
   */
  readonly whenAnswered: (act: () => void) => void;
}

/**
 * The grid's side of pagination (#269): the port a paginator binds to, which the grid
 * registers, and the bound pager's range, which `RowModel` cuts the view rows to. Only the binding
 * writes the bound pager; with none, the range is `null` and the grid shows every row (D4).
 */
export class GridPager implements PagerPort {
  /** The pager bound to the grid, at most one. */
  private readonly boundPager = signal<BoundPager | null>(null);

  /** The bound pager's range of the view rows, `null` without one. */
  readonly range: Signal<RowRange | null> = computed(() => this.boundPager()?.range() ?? null);

  /** The page the bound pager asks for, `null` without one (#283). */
  readonly requested: Signal<PageRequest | null> = computed(
    () => this.boundPager()?.requested() ?? null,
  );

  readonly listedRows = computed(() => this.inputs.listedRows());
  readonly isUnanswered = computed(() => this.inputs.isUnanswered());
  readonly rowCount = computed(() => this.inputs.rowCount());
  readonly hasGroupPages = computed(() => this.inputs.hasGroupPages());
  readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
  readonly gridElementId: string;

  constructor(private readonly inputs: GridPagerInputs) {
    this.intl = inputs.intl;
    this.gridElementId = inputs.gridElementId;
  }

  bind(pager: BoundPager): (() => void) | null {
    if (untracked(this.boundPager) !== null) {
      warnOfSecondPager();
      return null;
    }
    this.boundPager.set(pager);
    return () => {
      if (untracked(this.boundPager) === pager) {
        this.boundPager.set(null);
      }
    };
  }

  /** After a user sort: the bound pager decides what its position becomes (D5). */
  viewChanged(): void {
    if (this.inputs.isRemote()) {
      this.showFirst();
      return;
    }
    untracked(this.boundPager)?.viewChangedByUser();
  }

  /** A server is asked something else: the bound pager goes back to its first page (#283). */
  showFirst(): void {
    untracked(this.boundPager)?.showFirst();
  }

  /** Has the bound pager show a view row; a server's rows are those of the page (#882, D7). */
  showRow(index: number): void {
    if (!this.inputs.isRemote()) {
      untracked(this.boundPager)?.showRow(index);
    }
  }

  askAgain(): void {
    this.inputs.askAgain();
  }

  showStart(): void {
    if (!this.inputs.isRemote()) {
      this.scrollToStart();
    }
  }

  /** Scrolls a scrolling grid to its first data row. */
  scrollToStart(): void {
    if (!untracked(this.inputs.growWithRows)) {
      this.inputs.host.scrollTop = 0;
    }
  }

  announce(text: () => string): void {
    this.inputs.whenAnswered(() => this.inputs.announcer.announce(text()));
  }
}
