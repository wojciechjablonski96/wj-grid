import { type DestroyRef, computed, signal, untracked } from '@angular/core';
import type { WjGridColumn } from '../core/angular/wj-grid-column';
import type {
  CalculatedColumns,
  CalculatedColumnsPort,
} from '../core/contracts/calculated-columns-port';

const NONE: readonly WjGridColumn<unknown>[] = [];

/**
 * The grid's side of `wj-grid-calculated-columns` (#886, D18): the one place for it, and the columns
 * it made. How they are calculated is in the component, which most grids do not have.
 */
export class CalculatedPlaces {
  private readonly bound = signal<CalculatedColumns | null>(null);
  /** The calculated columns; none without the component. */
  readonly columns = computed(() => this.bound()?.columns() ?? NONE);
  /** What the component gets. */
  readonly port: CalculatedColumnsPort;

  constructor(
    private readonly destroyRef: Pick<DestroyRef, 'onDestroy'>,
    grid: Omit<CalculatedColumnsPort, 'bind'>,
  ) {
    this.port = { ...grid, bind: (calculated, onGone) => this.bind(calculated, onGone) };
  }

  private bind(calculated: CalculatedColumns, onGone: () => void): (() => void) | null {
    if (untracked(this.bound)) {
      return null;
    }
    this.bound.set(calculated);
    const forget = this.destroyRef.onDestroy(onGone);
    return () => {
      forget();
      this.bound.set(null);
    };
  }
}
