import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { ChartCells, ChartSource } from '../logic/chart-cells';
import type { CellMenuCommands } from './cell-menu-commands';

/** What a grid gives `wj-grid-chart` next to it (#891). What it means for a chart is not here. */
export interface ChartPort {
  readonly intl: Pick<WjGridIntl, 'locale'>;
  /** The marked cells, two at least; `null` without any. The same object while they are the same. */
  readonly marked: Signal<ChartCells | null>;
  /** Another object once the rows, the groups or the columns change. Cheap: it reads no value. */
  readonly source: Signal<ChartSource>;
  /**
   * Takes the one place there is, until the function it returns is called; `null` when it is taken.
   * `onGone` runs when the grid is destroyed before that.
   */
  bind(chart: CellMenuCommands, onGone: () => void): (() => void) | null;
  /** Gives the focus to the active cell, or to what stands for it. */
  focusCell(): void;
}
