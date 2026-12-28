import { computed, signal } from '@angular/core';
import type { RowExchangePort } from '../../core/contracts/row-exchange-port';
import { type RowPlace, type RowPlaces, placeBeside } from '../../core/logic/row-places';
import { parentAcrossRoots, topmostAt } from '../../core/logic/shadow-root';
import type { WjGridRowExchange } from '../../core/model/wj-grid-row-exchange';
import type { ExchangeGrid } from '../../core/services/row-exchanges';
import { MovableRows } from './movable-rows';
import { lineAt } from './row-line';

/**
 * A grid that gives rows to others of its group, and gets theirs (#289, D11 and D12). `RowMoving`
 * gives them; the grid that gets them finds the place, draws it and tells its app.
 */
export class RowExchange<T> implements ExchangeGrid {
  /** The other grids of the group. */
  readonly others = computed(() => this.port.exchanges.othersOf(this));

  /** The rows of this grid are dragged over another one. */
  readonly isAway = computed(() => this.port.exchanges.offer()?.source === this);

  /** The rows dragged over this grid from another one. */
  private readonly offered = computed(() => {
    const offer = this.port.exchanges.offer();
    return offer?.target === this ? (offer.rows as readonly T[]) : null;
  });

  /** Without places of its own: rows go to the grid as a whole, and last. */
  private readonly isOnePlace = computed(
    () => this.port.isSorted() || this.port.tree.isOn() || this.port.items().length === 0,
  );

  private readonly options = computed<RowPlaces | null>(() => {
    const rows = this.offered();
    return rows === null || this.isOnePlace() ? null : this.rows.placesForOthers(rows);
  });

  private readonly place = signal<RowPlace | null>(null);

  /** Whether the grid as a whole is where the rows would go. */
  readonly isAimedAt = computed(() => this.offered() !== null && this.isOnePlace());

  /** Where the line is drawn, in rem from the first row; `null` without any. */
  readonly line = computed(() => {
    const place = this.options() === null ? null : this.place();
    return place && this.port.keys().includes(place.key) ? lineAt(place, this.port) : null;
  });

  readonly host: HTMLElement;

  private readonly rows: MovableRows<T>;

  constructor(private readonly port: RowExchangePort<T>) {
    this.host = port.host;
    this.rows = new MovableRows(port);
    port.exchanges.join(this);
  }

  destroy(): void {
    this.port.exchanges.leave(this);
  }

  exchange(): WjGridRowExchange | undefined {
    return this.port.exchange();
  }

  /** The other grid of the group at a point of the viewport, if it is the topmost there. */
  gridAt(x: number, y: number): ExchangeGrid | null {
    const hosts = [this.host, ...this.others().map(({ host }) => host)];
    let element = topmostAt(x, y, hosts);
    while (element !== null && element !== this.host) {
      const grid = this.others().find(({ host }) => host === element);
      if (grid) {
        return grid;
      }
      element = parentAcrossRoots(element);
    }
    return null;
  }

  offerTo(target: ExchangeGrid, rows: readonly T[], y: number): void {
    this.port.exchanges.offerTo({ source: this, target, rows });
    target.aimAt(y);
  }

  withdraw(): void {
    this.port.exchanges.withdraw(this);
  }

  /** The grid the rows are over now asks for them; its name, or `null` when it has no place. */
  give(): string | null {
    const offer = this.port.exchanges.offer();
    const isTaken = offer?.source === this && offer.target.takeOffer();
    return isTaken ? (offer.target.exchange()?.label ?? '') : null;
  }

  /** Gives rows to a grid by its id, as the last ones; its name, or `null` when it is gone. */
  giveLast(id: string, rows: readonly T[]): string | null {
    const target = this.others().find((grid) => grid.exchange()?.id === id);
    target?.takeLast(rows, this.exchange()!.id);
    return target?.exchange()?.label ?? null;
  }

  scrollAtEdge(y: number, elapsedMs: number): void {
    this.port.pointer.scrollAtTopOrBottom(y, elapsedMs);
  }

  aimAt(y: number): void {
    const options = this.options();
    const pointed = options && this.port.pointer.nearestRow(y);
    if (!pointed) {
      this.place.set(null);
      return;
    }
    const { row, offset } = pointed;
    const point = { part: offset / this.port.heightOf(row), level: null };
    this.place.set(options.places[placeBeside(options, row, point)] ?? null);
  }

  takeOffer(): boolean {
    const offer = this.port.exchanges.offer();
    const rows = this.offered();
    const from = offer?.source.exchange()?.id;
    if (rows === null || from === undefined) {
      return false;
    }
    if (this.isOnePlace()) {
      this.takeLast(rows, from);
      return true;
    }
    const place = this.line() === null ? null : this.place();
    if (place === null) {
      return false;
    }
    this.port.emit({ rows, ...this.rows.requestForOthers(place, rows), from });
    return true;
  }

  takeLast(rows: readonly unknown[], from: string): void {
    const parent = this.port.tree.isOn() ? { parent: null } : {};
    const move = { anchor: null, side: 'after', changes: [], ...parent } as const;
    this.port.emit({ rows: rows as readonly T[], ...move, from });
  }
}
