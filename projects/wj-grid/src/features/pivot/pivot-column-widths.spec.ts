import { signal } from '@angular/core';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import { WJ_GRID_PIVOT_EN } from '../../core/i18n/pivot-texts';
import { PivotColumns } from './pivot-columns';
import { type PivotPortStub, type Shift, pivotPort } from './pivot-port.testing';

describe('PivotColumns, how wide they are', () => {
  let stub: PivotPortStub;
  let pivot: PivotColumns;

  beforeEach(() => {
    stub = pivotPort({ columns: ['role'], values: [{ columnId: 'hours' }] });
    stub.rowFields.set(['ward', 'day']);
    pivot = new PivotColumns(stub.port, signal(WJ_GRID_PIVOT_EN), signal(200));
  });

  function change(id: string, widths: Pick<WjGridColumn<Shift>, 'width' | 'minWidth'>): void {
    stub.columns.update((columns) =>
      columns.map((column) => (column.id === id ? { ...column, ...widths } : column)),
    );
  }

  it.each([
    { source: {}, width: 8 },
    { source: { width: 18 }, width: 18 },
    { source: { minWidth: 9 }, width: 9 },
  ])('has labels $width rem wide with a row field of $source', ({ source, width }) => {
    change('day', source);

    expect(pivot.columns()[0].width).toBe(width);
  });

  it.each([
    { source: {}, least: 5 },
    { source: { width: 3 }, least: 5 },
    { source: { width: 9 }, least: 9 },
    { source: { minWidth: 7 }, least: 7 },
    { source: { width: 6, minWidth: 8 }, least: 8 },
  ])('has totals $least rem wide or more with a value of $source', ({ source, least }) => {
    change('hours', source);

    const [, ...totals] = pivot.columns();
    expect(totals.length).toBeGreaterThan(0);
    totals.forEach(({ width, minWidth }) =>
      expect({ width, minWidth }).toEqual({ width: undefined, minWidth: least }),
    );
  });
});
