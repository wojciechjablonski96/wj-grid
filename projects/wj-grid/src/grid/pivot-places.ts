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
  /** The pivot that the models ask for; `null` for none (D2). */
  readonly wanted: Signal<Pivot | null>;
  /**
   * What the grid shows in place of its columns; `null` when it is not pivoted. The columns and the
   * rows of a server change together, when it answers (#889, D7).
   */
  readonly shown: Signal<Pivot<T> | null>;
  /** Whether a server sent a pivot, and the component that shows it is gone. */
  readonly isLost: Signal<boolean>;
  /** Whether there is a model, and nothing to make a pivot of it. */
  readonly isMissing: Signal<boolean>;

  constructor(
    private readonly destroyRef: Pick<DestroyRef, 'onDestroy'>,
    grid: Omit<PivotPort<T>, 'bind' | 'isWanted' | 'isShown'>,
    /** Whether a server has answered; never without one. */
    hasAnswer: Signal<boolean>,
  ) {
    this.isMissing = computed(() => grid.pivot() !== null && this.bound() === null);
    // It reads no rows and no columns: both are made from it.
    const wanted = computed(() =>
      grid.pivot() !== null && !grid.isRefused() ? this.bound() : null,
    );
    const answered = computed(() => (grid.sent() ? this.bound() : null));
    const shown = computed(() => (hasAnswer() ? answered() : wanted()));
    this.wanted = wanted;
    this.isLost = computed(() => grid.sent() !== null && this.bound() === null);
    // The rows it was made of are those of this grid.
    this.shown = shown as Signal<Pivot<T> | null>;
    // And a component next to the grid does not know the type of its rows.
    this.port = {
      ...(grid as unknown as Omit<PivotPort, 'bind' | 'isWanted' | 'isShown'>),
      isWanted: computed(() => wanted() !== null),
      isShown: computed(() => shown() !== null),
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
