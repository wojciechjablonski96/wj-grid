import type { Signal } from '@angular/core';
import type { WjGridRowExchange, WjGridRowsReceive } from '../model/wj-grid-row-exchange';
import type { RowExchanges } from '../services/row-exchanges';
import type { MovableRowsPort } from './movable-rows-port';
import type { PointerRowCommands } from './row-drag-port';

/** What `RowExchange` reads of the grid and calls on other owners (ADR-0007, #289). */
export interface RowExchangePort<T> extends MovableRowsPort<T> {
  readonly host: HTMLElement;
  readonly exchanges: RowExchanges;
  /** The `rowExchange` input. */
  readonly exchange: Signal<WjGridRowExchange | undefined>;
  readonly pointer: PointerRowCommands;
  readonly tree: { readonly isOn: Signal<boolean> };
  readonly isSorted: Signal<boolean>;
  /** The keys of the rows of the page. */
  readonly keys: Signal<readonly unknown[]>;
  /** Where a row starts, how tall it is, and with its detail, in rem. */
  offsetOf(index: number): number;
  heightOf(index: number): number;
  extentOf(index: number): number;
  /** Tells the app. */
  emit(rows: WjGridRowsReceive<T>): void;
}
