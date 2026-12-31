import { type DestroyRef, computed, signal, untracked } from '@angular/core';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import type { CellFormulas, CellFormulasPort } from '../core/contracts/cell-formulas-port';
import { hasFormulaAt } from '../core/logic/cell-change';
import { hasFormulas } from '../core/logic/formula-text';

/**
 * The grid's side of `wj-grid-formulas` (#887, D23): the one place for it, and what the grid shows of
 * it. Without the component there is no formula: the columns are those of the app.
 */
export class FormulaPlaces {
  private readonly bound = signal<CellFormulas | null>(null);
  readonly columns = computed(() => this.bound()?.columns() ?? this.port.appColumns());
  /** Why formulas are not calculated: with the rows of a server they never are (D18). */
  readonly notCalculated = computed(() => {
    if (this.port.isRemote()) {
      return 'remote';
    }
    return this.bound() === null ? 'component' : null;
  });
  /** Whether the numbers of the rows are addresses, which formulas name (D5). */
  readonly hasAddresses = computed(
    () =>
      this.notCalculated() === null && this.port.appColumns().some((column) => hasFormulas(column)),
  );
  /** The largest address. */
  readonly lastAddress = computed(() => this.port.rows().length);
  /** What the component gets. */
  readonly port: CellFormulasPort;

  constructor(
    private readonly destroyRef: Pick<DestroyRef, 'onDestroy'>,
    grid: Omit<CellFormulasPort, 'bind'>,
  ) {
    this.port = { ...grid, bind: (formulas, onGone) => this.bind(formulas, onGone) };
  }

  addressOf(row: unknown): number | null {
    return this.bound()?.addressOf(row) ?? null;
  }

  /** What a screen reader says after the value of a cell with a formula; `null` for the others. */
  descriptionOf<T>(column: WjGridResolvedColumn<T>, row: T): string | null {
    const formulas = this.bound();
    return formulas && hasFormulaAt(column, row) ? formulas.texts().formula : null;
  }

  private bind(formulas: CellFormulas, onGone: () => void): (() => void) | null {
    if (untracked(this.bound)) {
      return null;
    }
    this.bound.set(formulas);
    const forget = this.destroyRef.onDestroy(onGone);
    return () => {
      forget();
      this.bound.set(null);
    };
  }
}
