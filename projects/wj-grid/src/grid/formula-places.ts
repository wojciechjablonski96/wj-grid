import { type DestroyRef, computed, signal, untracked } from '@angular/core';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import type { CellFormulaWriter } from '../core/contracts/cell-editing-port';
import type { CellFormulas, CellFormulasPort } from '../core/contracts/cell-formulas-port';
import type { FormulaCell } from '../core/contracts/formula-editor';
import { hasFormulaAt } from '../core/logic/cell-change';
import { hasFormulas } from '../core/logic/formula-text';
import {
  type FormulaBlocks,
  type FormulaEntry,
  type FormulaPlace,
  type FormulaReading,
  type LiftedContent,
  NO_FORMULAS,
} from '../core/logic/formula-writing';

/**
 * The grid's side of `wj-grid-formulas` (#887, D23): the one place for it, and what the grid shows of
 * it. Without the component there is no formula: the columns are those of the app.
 */
export class FormulaPlaces implements FormulaBlocks, CellFormulaWriter {
  private readonly bound = signal<CellFormulas | null>(null);
  readonly columns = computed(() => this.bound()?.columns() ?? this.port.appColumns());
  private readonly hasColumns = computed(() =>
    this.port.appColumns().some((column) => hasFormulas(column)),
  );
  /** Whether there are formulas, and nothing to calculate them. */
  readonly isMissing = computed(() => this.hasColumns() && this.bound() === null);
  /**
   * Whether the numbers of the rows are addresses, which formulas name (D5). The formulas of a server
   * are never calculated (D18).
   */
  readonly hasAddresses = computed(
    () => this.hasColumns() && this.bound() !== null && !this.port.isRemote(),
  );
  /** The words for who writes a formula; `null` where none can be (D2). */
  readonly texts = computed(() => (this.hasAddresses() ? this.bound()!.texts() : null));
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

  open(place: FormulaPlace): FormulaCell | null {
    return this.bound()?.open(place) ?? null;
  }

  lift(place: FormulaPlace): LiftedContent {
    return (this.bound() ?? NO_FORMULAS).lift(place);
  }

  readBlock(entries: readonly FormulaEntry[]): readonly FormulaReading[] {
    return (this.bound() ?? NO_FORMULAS).readBlock(entries);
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
