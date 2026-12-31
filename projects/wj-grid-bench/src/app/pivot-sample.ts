import { Injector, WritableSignal } from '@angular/core';
import type { WjGridColumn, WjGridPivot } from '@wojciechjablonski/grid-angular';

import { GridMeasure, MeasureRow, afterPaint, collectGarbage } from './grid-measure';

/** The values that get columns, and the groups of rows next to them (#888). */
const COLUMN_VALUES = 12;
const ROW_GROUPS = 500;

/** The field of the rows, that of the columns, and the number that is totalled. */
const ROW_FIELD = 'c0';
const COLUMN_FIELD = 'c2';
const NUMBER = 'c1';

/** The id of one of the made columns, the first in view, for a sort of the groups by it. */
export const MADE_COLUMN = `pivot:[[["${COLUMN_FIELD}","Value 0"]],"${NUMBER}",null]`;

/** Four totals for each value: 12 × 4 columns, the goal of docs/designs/wj-grid-888-pivot.md. */
const PIVOT: WjGridPivot = {
  columns: [COLUMN_FIELD],
  values: [
    { columnId: NUMBER },
    { columnId: NUMBER, aggregate: 'average' },
    { columnId: NUMBER, aggregate: 'min' },
    { columnId: NUMBER, aggregate: 'max' },
  ],
};

/** What a pivot is made of on the bench page. */
export interface PivotTarget {
  readonly columns: WritableSignal<readonly WjGridColumn<MeasureRow>[]>;
  readonly groupBy: WritableSignal<readonly string[]>;
  readonly pivot: WritableSignal<WjGridPivot | null>;
  /** Whether the component that makes the columns is there. */
  readonly hasPivot: WritableSignal<boolean>;
  readonly grid: () => HTMLElement;
}

/** `columns` with two that a pivot can go by, whose values meet in every pair, and a total. */
function pivotColumns(columns: readonly WjGridColumn<MeasureRow>[]): WjGridColumn<MeasureRow>[] {
  return columns.map((column): WjGridColumn<MeasureRow> => {
    switch (column.id) {
      case ROW_FIELD:
        return {
          ...column,
          groupable: true,
          value: ({ id }) => `Group ${Math.floor(id / COLUMN_VALUES) % ROW_GROUPS}`,
        };
      case COLUMN_FIELD:
        return {
          ...column,
          type: 'text',
          groupable: true,
          value: ({ id }) => `Value ${id % COLUMN_VALUES}`,
        };
      case NUMBER:
        return { ...column, aggregate: 'sum' };
      default:
        return column;
    }
  });
}

/** Puts the component there, with the columns that a pivot can use, and no pivot yet. */
export function preparePivot(target: PivotTarget): void {
  target.columns.update(pivotColumns);
  target.hasPivot.set(true);
}

/** The choice that is timed: the fields of the rows and of the columns, at once. */
export function turnPivotOn({ groupBy, pivot }: PivotTarget): void {
  groupBy.set([ROW_FIELD]);
  pivot.set(PIVOT);
}

export function turnPivotOff({ groupBy, pivot }: PivotTarget): void {
  pivot.set(null);
  groupBy.set([]);
}

/** Leaves the page as before `preparePivot`, with the `columns` it had. */
export function removePivot(
  target: PivotTarget,
  columns: readonly WjGridColumn<MeasureRow>[],
): void {
  turnPivotOff(target);
  target.hasPivot.set(false);
  target.columns.set(columns);
}

/** Whether the grid shows every column of the pivot, drawn or beside what is in view. */
function showsPivot(grid: HTMLElement): boolean {
  const columns = Number(grid.querySelector('[aria-colcount]')?.getAttribute('aria-colcount'));
  return columns > COLUMN_VALUES * PIVOT.values.length;
}

/** One sample of a pivot of the rows shown (#888): ms from the choice to the settled end point. */
export async function samplePivot(
  target: PivotTarget,
  measure: GridMeasure,
  injector: Injector,
): Promise<number> {
  const columns = target.columns();
  await measure.timeToRender(() => preparePivot(target), injector);
  try {
    collectGarbage();
    await afterPaint();
    const time = await measure.timeToRender(() => turnPivotOn(target), injector);
    if (!showsPivot(target.grid()) || measure.dataCellCount(target.grid()) === 0) {
      throw new Error('wjGridBench: no work measured');
    }
    return time;
  } finally {
    await measure.timeToRender(() => removePivot(target, columns), injector);
  }
}
