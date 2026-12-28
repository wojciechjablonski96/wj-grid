import type { Signal } from '@angular/core';
import type { ColumnReads } from '../contracts/column-commands';
import type { FocusCommands } from '../contracts/focus-commands';
import type { WjGridLayout } from '../model/wj-grid-layout';

/**
 * Where focus goes when a dialog of the grid closes: the header its menu came from, the cell of the
 * filter row whose button opened it, or the element that had focus when the app opened it.
 */
export type ReturnTo =
  | { readonly columnId: string }
  | { readonly filterCellOf: string }
  | { readonly element: HTMLElement | null };

/** What {@link returnFocus} reads of the grid and calls. */
export interface ReturnFocusPort<T> {
  readonly layout: Signal<WjGridLayout>;
  readonly columnModel: Pick<ColumnReads<T>, 'resolved'>;
  readonly focus: Pick<FocusCommands, 'activate' | 'activateFilter' | 'focusTarget'>;
  headerCellOf(columnId: string): HTMLElement | null;
  /** The cell of a column in the filter row; null without the row (#273). */
  filterCellOf(columnId: string): HTMLElement | null;
}

/**
 * Gives focus back after a dialog: to the header, the filter cell or the element it came from, else
 * to the active cell. Cards have no header; a filter cell that went leaves its header.
 */
export function returnFocus<T>(returnTo: ReturnTo, port: ReturnFocusPort<T>): void {
  if ('element' in returnTo) {
    const target = returnTo.element?.isConnected ? returnTo.element : port.focus.focusTarget();
    target?.focus({ preventScroll: true });
    return;
  }
  const filterCell = 'filterCellOf' in returnTo ? port.filterCellOf(returnTo.filterCellOf) : null;
  if ('filterCellOf' in returnTo && filterCell) {
    port.focus.activateFilter(returnTo.filterCellOf);
    filterCell.focus({ preventScroll: true });
    return;
  }
  const columnId = 'filterCellOf' in returnTo ? returnTo.filterCellOf : returnTo.columnId;
  const index = port.columnModel.resolved().findIndex((column) => column.id === columnId);
  if (index >= 0 && port.layout() === 'table') {
    port.focus.activate({ row: 0, column: index });
    port.headerCellOf(columnId)?.focus({ preventScroll: true });
    return;
  }
  port.focus.focusTarget()?.focus({ preventScroll: true });
}
