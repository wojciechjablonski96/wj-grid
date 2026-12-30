import { computed, isDevMode, signal } from '@angular/core';
import type { FilterDialogPort, FilterValuesFrom } from '../../core/contracts/filtering-port';
import type { DistinctValue } from '../../core/logic/distinct-values';
import { type ReturnTo, returnFocus } from '../../core/services/return-focus';
import type { WjGridColumnType } from '../../core/model/wj-grid-column-base';
import type { WjGridColumnFilter } from '../../core/model/wj-grid-filter';

/** What the filter dialog is about, as it was when it opened (#273, D6). */
export interface FilterSubject {
  readonly columnId: string;
  readonly header: string;
  readonly type: WjGridColumnType;
  /** The column's filter that takes effect, or null. */
  readonly filter: WjGridColumnFilter | null;
  /** Where its values come from. */
  readonly valuesFrom: FilterValuesFrom;
  /** Whether conditions and values can be asked together (#884, D4). */
  readonly canAskBoth: boolean;
}

/** The filter dialog: which column it is open for, and where focus goes when it closes. */
export class FilterDialogState<T> {
  private readonly open = signal<{ subject: FilterSubject; returnTo: ReturnTo } | null>(null);

  /** The column the dialog is open for; null while closed. */
  readonly subject = computed(() => this.open()?.subject ?? null);

  /** The dialog's column went, or is no longer `filterable`: it closes and writes nothing. */
  readonly isStale = computed(() => {
    const subject = this.subject();
    return subject !== null && !this.filterable(subject.columnId);
  });

  /** The values of its column now; those of the rows are asked for once, when first shown. */
  readonly distinctValues = (): readonly DistinctValue[] => {
    const subject = this.subject();
    return subject ? this.port.distinctValues(subject.columnId) : [];
  };

  constructor(private readonly port: FilterDialogPort<T>) {}

  /**
   * Opens the dialog of a `filterable` column, shown or not. A gesture ends first, as a release
   * would; then the menu and the tooltip close.
   */
  openFor(columnId: string, returnTo: ReturnTo): void {
    if (this.open()) {
      return;
    }
    const column = this.filterable(columnId);
    if (!column) {
      if (isDevMode()) {
        console.warn(`wj-grid: no filterable column "${columnId}" to filter; ignored.`);
      }
      return;
    }
    this.port.gestures.endGesture('commit');
    this.port.menuStatus.close();
    this.port.cellTooltip.hideTooltip();
    const subject: FilterSubject = {
      columnId,
      header: column.header,
      type: column.type ?? 'text',
      filter: this.port.effectiveFilters().get(columnId) ?? null,
      valuesFrom: this.port.filterValuesFrom(columnId),
      canAskBoth: this.port.canAskBoth(),
    };
    this.open.set({ subject, returnTo });
  }

  /** The dialog closed: focus goes back to where it was opened from. */
  onClosed(): void {
    const open = this.open();
    this.open.set(null);
    if (open) {
      returnFocus(open.returnTo, this.port);
    }
  }

  private filterable(columnId: string) {
    return this.port.columns().find((column) => column.id === columnId && column.filterable);
  }
}
