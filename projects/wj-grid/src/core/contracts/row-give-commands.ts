import type { Signal } from '@angular/core';
import type { ExchangeGrid } from '../services/row-exchanges';

/** What `RowMoving` calls to give rows to another grid: `RowExchange` (#289, D11). */
export interface RowGiveCommands<T> {
  /** The other grids of the group. */
  readonly others: Signal<readonly ExchangeGrid[]>;
  /** The rows are over another grid. */
  readonly isAway: Signal<boolean>;
  gridAt(x: number, y: number): ExchangeGrid | null;
  offerTo(target: ExchangeGrid, rows: readonly T[], y: number): void;
  withdraw(): void;
  /** Both give the name of the grid that took them; `null` when none did. */
  give(): string | null;
  giveLast(id: string, rows: readonly T[]): string | null;
}
