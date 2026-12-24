import type { Signal } from '@angular/core';
import type { ColumnReads } from '../contracts/column-commands';
import type { FocusCommands } from '../contracts/focus-commands';
import type { WjGridLayout } from '../model/wj-grid-card';

/**
 * Where focus goes when a dialog of the grid closes: the header its menu came from, or the element
 * that had focus when the app opened it.
 */
export type ReturnTo = { readonly columnId: string } | { readonly element: HTMLElement | null };

/** What {@link returnFocus} reads of the grid and calls. */
export interface ReturnFocusPort<T> {
  readonly layout: Signal<WjGridLayout>;
  readonly columnModel: Pick<ColumnReads<T>, 'resolved'>;
  readonly focus: Pick<FocusCommands, 'activate' | 'focusTarget'>;
  headerCellOf(columnId: string): HTMLElement | null;
}

/**
 * Gives focus back after a dialog: to the header or the element it came from, else to the active
 * cell. Cards have no header.
 */
export function returnFocus<T>(returnTo: ReturnTo, port: ReturnFocusPort<T>): void {
  if ('element' in returnTo) {
    const target = returnTo.element?.isConnected ? returnTo.element : port.focus.focusTarget();
    target?.focus({ preventScroll: true });
    return;
  }
  const { columnId } = returnTo;
  const index = port.columnModel.resolved().findIndex((column) => column.id === columnId);
  if (index >= 0 && port.layout() === 'table') {
    port.focus.activate({ row: 0, column: index });
    port.headerCellOf(columnId)?.focus({ preventScroll: true });
    return;
  }
  port.focus.focusTarget()?.focus({ preventScroll: true });
}
