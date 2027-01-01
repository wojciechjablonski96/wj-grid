import { Injector, WritableSignal } from '@angular/core';
import type { WjGridColumn } from '@wojciechjablonski/grid-angular';

import { GridMeasure, MeasureRow, afterPaint, collectGarbage } from './grid-measure';

/** The columns that the chart reads: the names, a text, and two of numbers. */
const CHART_COLUMNS: readonly string[] = ['c0', 'c1', 'c5'];

/** What a chart is made of on the bench page. */
export interface ChartTarget {
  readonly rows: WritableSignal<readonly MeasureRow[]>;
  readonly columns: WritableSignal<readonly WjGridColumn<MeasureRow>[]>;
  /** Whether cells can be marked. */
  readonly marksCells: WritableSignal<boolean>;
  /** Whether the chart is there, open or closed. */
  readonly hasChart: WritableSignal<boolean>;
  readonly isChartOpen: WritableSignal<boolean>;
  readonly grid: () => HTMLElement;
}

/** The columns of the chart, also in a narrow window. */
function chartColumns(columns: readonly WjGridColumn<MeasureRow>[]): WjGridColumn<MeasureRow>[] {
  return columns
    .filter(({ id }) => CHART_COLUMNS.includes(id))
    .map((column) => ({ ...column, hideBelow: undefined }));
}

/** Marks every cell of the grid, as a user does with Ctrl+A in a cell that is not of a pinned row. */
function markEveryCell(grid: HTMLElement): void {
  const cell = grid.querySelector<HTMLElement>('.sizer [data-wj-grid-cell]');
  if (!cell) {
    throw new Error('wjGridBench: no cell to mark');
  }
  cell.focus();
  const init = { key: 'a', ctrlKey: true, bubbles: true, cancelable: true };
  cell.dispatchEvent(new KeyboardEvent('keydown', init));
}

/** Whether a chart is drawn. */
function showsChart(grid: HTMLElement): boolean {
  return grid.parentElement?.querySelector('wj-grid-chart svg.drawing') != null;
}

/**
 * One sample of a chart of every row (#891), with three columns: ms from its opening, which reads
 * the cells that are marked already, to the settled end point.
 */
export async function sampleChart(
  target: ChartTarget,
  measure: GridMeasure,
  injector: Injector,
): Promise<number> {
  const columns = target.columns();
  const rows = target.rows();
  await measure.timeToRender(() => {
    // Another array, or the grid would have the rows by their keys from the last sample.
    target.rows.set([...rows]);
    target.columns.set(chartColumns(columns));
    target.marksCells.set(true);
    target.hasChart.set(true);
  }, injector);
  try {
    await measure.timeToRender(() => markEveryCell(target.grid()), injector);
    collectGarbage();
    await afterPaint();
    const time = await measure.timeToRender(() => target.isChartOpen.set(true), injector);
    if (!showsChart(target.grid())) {
      throw new Error('wjGridBench: no work measured');
    }
    return time;
  } finally {
    await measure.timeToRender(() => {
      target.isChartOpen.set(false);
      target.hasChart.set(false);
      target.marksCells.set(false);
      target.columns.set(columns);
      target.rows.set(rows);
    }, injector);
  }
}
