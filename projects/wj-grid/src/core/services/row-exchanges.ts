import { Injectable, signal } from '@angular/core';
import type { WjGridRowExchange } from '../model/wj-grid-row-exchange';

/** A grid as the others of its group see it. The rows are the app's, of one type in a group. */
export interface ExchangeGrid {
  readonly host: HTMLElement;
  /** The `rowExchange` input. */
  exchange(): WjGridRowExchange | undefined;
  /** Scrolls it when a pointer at a height of the viewport is at an edge of it. */
  scrollAtEdge(y: number, elapsedMs: number): void;
  /** Rows on offer are dragged over it, at a height of the viewport. */
  aimAt(y: number): void;
  /** Asks its app for the rows on offer, where they were dragged to; `false` without a place. */
  takeOffer(): boolean;
  /** Asks its app for rows, as the last ones. */
  takeLast(rows: readonly unknown[], from: string): void;
}

/** Rows dragged over another grid. */
export interface RowOffer {
  readonly source: ExchangeGrid;
  readonly target: ExchangeGrid;
  readonly rows: readonly unknown[];
}

/** The grids that give rows to each other, and the rows dragged from one to another (#289, D11). */
@Injectable({ providedIn: 'root' })
export class RowExchanges {
  private readonly grids = signal<readonly ExchangeGrid[]>([]);

  private readonly current = signal<RowOffer | null>(null);
  readonly offer = this.current.asReadonly();

  join(grid: ExchangeGrid): void {
    this.grids.update((grids) => [...grids, grid]);
  }

  /** A grid goes away, with what is dragged from it or over it. */
  leave(grid: ExchangeGrid): void {
    this.grids.update((grids) => grids.filter((other) => other !== grid));
    const offer = this.current();
    if (offer?.source === grid || offer?.target === grid) {
      this.current.set(null);
    }
  }

  /** The other grids of the group of one, in the order they came. */
  othersOf(grid: ExchangeGrid): readonly ExchangeGrid[] {
    const group = grid.exchange()?.group;
    return group === undefined
      ? []
      : this.grids().filter((other) => other !== grid && other.exchange()?.group === group);
  }

  offerTo(offer: RowOffer): void {
    const { source, target, rows } = this.current() ?? {};
    if (source !== offer.source || target !== offer.target || rows !== offer.rows) {
      this.current.set(offer);
    }
  }

  /** The rows of a grid are over no other one any more. */
  withdraw(source: ExchangeGrid): void {
    if (this.current()?.source === source) {
      this.current.set(null);
    }
  }
}
