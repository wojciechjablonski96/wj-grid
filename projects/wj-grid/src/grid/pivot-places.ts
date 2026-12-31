import { type DestroyRef, type Signal, computed, signal, untracked } from '@angular/core';
import type { Pivot, PivotPort } from '../core/contracts/pivot-port';

/**
 * The grid's side of `wj-grid-pivot` (#888, D19): the one place for it. What the columns and the
 * cells are is in the component, which most grids do not have.
 */
export class PivotPlaces<T> {
  private readonly bound = signal<Pivot | null>(null);
  /** What the component gets. */
  readonly port: PivotPort;
  /** What the grid shows in place of its columns; `null` when it is not pivoted (D2). */
  readonly shown: Signal<Pivot<T> | null>;
  /** Whether there is a model, and nothing to make a pivot of it. */
  readonly isMissing: Signal<boolean>;

  constructor(
    private readonly destroyRef: Pick<DestroyRef, 'onDestroy'>,
    grid: Omit<PivotPort<T>, 'bind' | 'isOn'> & {
      /** A server or a tree has the rows: there is no pivot of them. */
      readonly isRefused: Signal<boolean>;
    },
  ) {
    const { isRefused, ...given } = grid;
    this.isMissing = computed(() => grid.pivot() !== null && this.bound() === null);
    // It reads no rows and no columns: both are made from it.
    const shown = computed(() => (grid.pivot() !== null && !isRefused() ? this.bound() : null));
    // The rows it was made of are those of this grid.
    this.shown = shown as Signal<Pivot<T> | null>;
    // And a component next to the grid does not know the type of its rows.
    this.port = {
      ...(given as unknown as Omit<PivotPort, 'bind' | 'isOn'>),
      isOn: computed(() => shown() !== null),
      bind: (pivot, onGone) => this.bind(pivot, onGone),
    };
  }

  private bind(pivot: Pivot, onGone: () => void): (() => void) | null {
    if (untracked(this.bound)) {
      return null;
    }
    this.bound.set(pivot);
    const forget = this.destroyRef.onDestroy(onGone);
    return () => {
      forget();
      this.bound.set(null);
    };
  }
}
