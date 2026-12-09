import { Signal, computed, signal, untracked } from '@angular/core';
import type { BoundPager, PagerPort, RowRange } from '../core/contracts/pager-port';
import type { WjGridIntl } from '../core/i18n/wj-grid-intl';
import type { GridAnnouncer } from '../core/services/grid-announcer';
import { registerPagerPort } from '../core/services/pager-registry';
import { warnOfSecondPager } from './dev-warnings';

/** What {@link GridPager} reads of the grid. */
export interface GridPagerInputs {
  /** The grid component: the key the paginator finds the port by. */
  readonly grid: object;
  /** The grid's host, its scroll container (#267). */
  readonly host: HTMLElement;
  readonly growWithRows: Signal<boolean>;
  /** `RowModel.rowCount`; a function, as the row model is built after the pager. */
  readonly rowCount: () => number;
  readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
  readonly announcer: Pick<GridAnnouncer, 'announce'>;
  /** The id of the element with `role="grid"`. */
  readonly gridElementId: string;
}

/**
 * The grid's side of pagination (#269): the port a paginator binds to, registered under the grid
 * component, and the bound pager's range, which `RowModel` cuts the view rows to. Only the binding
 * writes the bound pager; with none, the range is `null` and the grid shows every row (D4).
 */
export class GridPager implements PagerPort {
  /** The pager bound to the grid, at most one. */
  private readonly boundPager = signal<BoundPager | null>(null);

  /** The bound pager's range of the view rows, `null` without one. */
  readonly range: Signal<RowRange | null> = computed(() => this.boundPager()?.range() ?? null);

  readonly rowCount = computed(() => this.inputs.rowCount());
  readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
  readonly gridElementId: string;

  constructor(private readonly inputs: GridPagerInputs) {
    this.intl = inputs.intl;
    this.gridElementId = inputs.gridElementId;
    registerPagerPort(inputs.grid, this);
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
    untracked(this.boundPager)?.viewChangedByUser();
  }

  showStart(): void {
    if (!untracked(this.inputs.growWithRows)) {
      this.inputs.host.scrollTop = 0;
    }
  }

  announce(text: string): void {
    this.inputs.announcer.announce(text);
  }
}
