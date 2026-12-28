import type { Signal, WritableSignal } from '@angular/core';
import type { QuickFilterPort, QuickFilteringPort } from '../../core/contracts/quick-filter-port';
import type { WjGridIntl } from '../../core/angular/wj-grid-intl';

/**
 * The quick filter written by the user: the only writer of the `quickFilter` model after a user
 * action, and what `wj-grid-quick-filter` reads of the grid (#274, D8).
 */
export class QuickFiltering implements QuickFilterPort {
  readonly text: Signal<string>;
  readonly intl: Pick<WjGridIntl, 'texts'>;

  constructor(
    private readonly quickFilter: WritableSignal<string>,
    private readonly port: QuickFilteringPort,
  ) {
    this.text = port.text;
    this.intl = port.intl;
  }

  /** The text is kept as typed; only other words change the rows, the page and what is read out. */
  apply(text: string): void {
    if (text === this.text()) {
      return;
    }
    const before = this.port.words();
    this.quickFilter.set(text);
    this.port.stateWritten();
    if (this.port.words() !== before) {
      this.port.rowsChanged();
      this.port.announcer.announceLater(() => this.result());
    }
  }

  private result(): string {
    const texts = this.port.intl.texts();
    const rows = texts.filteredRows(this.port.rowCount(), this.port.totalCount());
    return this.port.words().length > 0 ? rows : `${texts.quickFilterRemoved}. ${rows}`;
  }
}
