import type { Signal } from '@angular/core';
import type { WjGridColumn } from '../angular/wj-grid-column';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { WjGridFormulaTexts } from '../i18n/formula-texts';
import type { NamedColumn } from '../logic/expression-notation';
import type { FormulaBlocks, FormulaPlace } from '../logic/formula-writing';
import type { FormulaCell } from './formula-editor';

/** What `wj-grid-formulas` gives the grid (#887, D23). */
export interface CellFormulas extends FormulaBlocks {
  /** The columns of the app, those with `formulas` replaced by ones that have the results. */
  readonly columns: Signal<readonly WjGridColumn<unknown>[]>;
  /**
   * The number of a row in the sheet, which is that of the open field while there is one (D15);
   * `null` for a row that is not in it.
   */
  addressOf(row: unknown): number | null;
  /** Begins to write in a cell; `null` when nothing is calculated (D2). */
  open(place: FormulaPlace): FormulaCell | null;
  readonly texts: Signal<WjGridFormulaTexts>;
}

/**
 * What a grid gives `wj-grid-formulas` next to it (#887, D23): inputs of the app alone. The columns
 * that it makes are among those of the grid, so what comes from all the columns, or from the rows
 * shown, would be a circle.
 */
export interface CellFormulasPort {
  /** Takes the one place there is; `null` when it is taken. `onGone` runs if the grid is destroyed. */
  bind(formulas: CellFormulas, onGone: () => void): (() => void) | null;
  /** The columns, as the app gave them. */
  readonly appColumns: Signal<readonly WjGridColumn<unknown>[]>;
  /** The columns that people calculate, which formulas cannot name (D4). */
  readonly calculated: Signal<readonly NamedColumn[]>;
  /** All the rows of the app, in its order: the sheet. */
  readonly rows: Signal<readonly unknown[]>;
  /** `null` without a `rowId`. */
  readonly rowId: Signal<((row: unknown) => string | number) | null>;
  readonly isRemote: Signal<boolean>;
  readonly intl: Pick<WjGridIntl, 'locale' | 'texts'>;
}
